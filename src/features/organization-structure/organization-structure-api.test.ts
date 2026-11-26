import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  getBranches,
  getMembers,
  runStructureMutation,
} from './organization-structure-api'

describe('organization structure API contract', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('loads all tenant branches with tenant-scoped headers and validates the response', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{ branch_id: 'branch-1', name: 'Central', slug: 'central', status: 'active' }],
      },
    } as AxiosResponse)

    await expect(getBranches()).resolves.toMatchObject([{ branch_id: 'branch-1', name: 'Central' }])
    expect(request).toHaveBeenCalledWith('/branches', {
      headers: scopedRequestHeaders('tenant'),
      params: { status: 'all' },
    })
  })

  it('normalizes linked and unlinked member identifiers without inventing account IDs', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [
          { member_id: 'member-1', user_id: 17, first_name: 'Ada', last_name: 'A.' },
          { member_id: 'member-2', user_id: null, first_name: 'Unlinked', last_name: 'Member' },
        ],
      },
    } as AxiosResponse)

    await expect(getMembers()).resolves.toMatchObject([
      { member_id: 'member-1', user_id: '17', first_name: 'Ada' },
      { member_id: 'member-2', user_id: null },
    ])
  })

  it('maps supported structure mutations to the inspected tenant endpoints', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: null },
    } as AxiosResponse)

    await runStructureMutation({
      type: 'assign-region-branch',
      id: 'region-1',
      branchId: 'branch-1',
    })
    await runStructureMutation({
      type: 'assign-region-supervisor',
      id: 'region-1',
      userId: 'tenant-user-1',
    })
    await runStructureMutation({
      type: 'create-department',
      payload: { name: 'Worship', leader_id: 'member-1', status: 'active' },
    })

    expect(request).toHaveBeenNthCalledWith(
      1,
      '/regions/assign-branches/region-1',
      { branch_ids: ['branch-1'] },
      { headers: scopedRequestHeaders('tenant') },
    )
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/regions/assign-supervisor/region-1',
      { user_id: 'tenant-user-1', role: 'regional_supervisor' },
      { headers: scopedRequestHeaders('tenant') },
    )
    expect(request).toHaveBeenNthCalledWith(
      3,
      '/departments/create',
      { name: 'Worship', leader_id: 'member-1', status: 'active' },
      { headers: scopedRequestHeaders('tenant') },
    )
  })

  it('rejects malformed API lists instead of presenting fabricated empty data', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: { branches: [] } },
    } as AxiosResponse)

    await expect(getBranches()).rejects.toThrow('The API returned an invalid branch list.')
  })
})
