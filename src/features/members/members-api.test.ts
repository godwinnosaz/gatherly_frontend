import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  createMember,
  getMember,
  getMembers,
  MemberWorkflowError,
} from './members-api'

const member = {
  member_id: 'member-1',
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'ada@example.com',
  phone: '+2348000000000',
  status: 'active',
  user_id: null,
}

describe('member API contract', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('uses server-side filters, branch context, and root pagination metadata', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [member],
        pagination: { page: 2, limit: 25, total: 26, pages: 2 },
      },
    } as AxiosResponse)

    await expect(
      getMembers({
        page: 2,
        limit: 25,
        search: 'Ada',
        status: 'active',
        branchId: 'branch-7',
      }),
    ).resolves.toEqual({
      members: [expect.objectContaining({ member_id: 'member-1', status: 'active' })],
      pagination: { page: 2, limit: 25, total: 26, pages: 2 },
    })
    expect(request).toHaveBeenCalledWith('/members', {
      headers: scopedRequestHeaders('tenant', 'branch-7'),
      params: { page: 2, limit: 25, search: 'Ada', status: 'active' },
    })
  })

  it('fails explicitly when the API omits pagination for a paginated request', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: [member] },
    } as AxiosResponse)

    await expect(
      getMembers({ page: 1, limit: 25, search: '', status: 'all', branchId: '' }),
    ).rejects.toThrow('The API response did not include member pagination metadata.')
  })

  it('loads a tenant-scoped member profile through the resolved show action', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: { ...member, branches: [], departments: [] },
      },
    } as AxiosResponse)

    await expect(getMember('member/1', 'branch-7')).resolves.toMatchObject({
      member_id: 'member-1',
      branches: [],
      departments: [],
    })
    expect(request).toHaveBeenCalledWith('/members/show/member%2F1', {
      headers: scopedRequestHeaders('tenant', 'branch-7'),
    })
  })

  it('creates a member profile without creating a login, then adds supported associations', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: member },
    } as AxiosResponse)
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({
      data: { status: true, message: 'Member updated' },
    } as AxiosResponse)

    await expect(
      createMember({
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.com',
        phone: '+2348000000000',
        date_of_birth: '',
        branchId: 'branch-7',
        departmentId: 'department-4',
      }),
    ).resolves.toMatchObject({ member_id: 'member-1' })

    expect(post).toHaveBeenNthCalledWith(
      1,
      '/members',
      {
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.com',
        phone: '+2348000000000',
      },
      { headers: scopedRequestHeaders('tenant', 'branch-7') },
    )
    expect(post).toHaveBeenNthCalledWith(
      2,
      '/branches/assignMember/branch-7',
      { member_id: 'member-1', is_primary: false },
      { headers: scopedRequestHeaders('tenant', 'branch-7') },
    )
    expect(put).toHaveBeenCalledWith(
      '/members/update/member-1',
      { department_id: 'department-4' },
      { headers: scopedRequestHeaders('tenant', 'branch-7') },
    )
    expect(post.mock.calls[0]?.[1]).not.toHaveProperty('role')
    expect(post.mock.calls[0]?.[1]).not.toHaveProperty('user_id')
  })

  it('parses the privacy-safe cross-tenant contact-match flag without exposing another tenant', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          member,
          cross_tenant_contact_match: true,
        },
      },
    } as AxiosResponse)

    await expect(
      createMember({
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.com',
        phone: '+2348000000000',
        date_of_birth: '',
        branchId: '',
        departmentId: '',
      }),
    ).resolves.toMatchObject({
      member_id: 'member-1',
      cross_tenant_contact_match: true,
    })
  })

  it('reports a saved member when branch assignment fails instead of masking partial creation', async () => {
    vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        data: { status: true, data: member },
      } as AxiosResponse)
      .mockRejectedValueOnce(new Error('Branch assignment denied'))

    await expect(
      createMember({
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.com',
        phone: '',
        date_of_birth: '',
        branchId: 'branch-7',
        departmentId: '',
      }),
    ).rejects.toMatchObject({
      name: 'MemberWorkflowError',
      memberCreated: true,
      memberId: 'member-1',
      message: expect.stringContaining('Branch assignment denied'),
    } satisfies Partial<MemberWorkflowError>)
  })
})
