import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const membersQueryKey = ['tenant-members'] as const

export type MemberStatus = 'active' | 'inactive' | 'archived' | 'pending'

export interface MemberRecord {
  member_id: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  status: MemberStatus
  user_id: string | null
  date_of_birth?: string | null
  created_at?: string | null
  joined_at?: string | null
  address?: string | null
  gender?: string | null
  branch_id?: string | null
  branch_name?: string | null
  department_id?: string | null
  department_name?: string | null
  branches?: MemberBranch[]
  departments?: MemberDepartment[]
  cross_tenant_contact_match?: boolean
  [key: string]: unknown
}

export interface MemberBranch {
  branch_id: string
  branch_name: string
  branch_status?: string
  membership_status?: string
  is_primary?: boolean | number | string
  joined_at?: string | null
  left_at?: string | null
}

export interface MemberDepartment {
  department_id: string
  name: string
  description?: string | null
  role?: string
  created_at?: string | null
}

export interface MemberPage {
  members: MemberRecord[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
}

export interface MemberFilters {
  page: number
  limit: number
  search: string
  status: MemberStatus | 'all'
  branchId: string
}

export interface NewMemberInput {
  first_name: string
  last_name: string
  email: string
  phone: string
  date_of_birth: string
  branchId: string
  departmentId: string
}

export class MemberWorkflowError extends Error {
  readonly memberId: string | null
  readonly memberCreated: boolean

  constructor(message: string, memberCreated: boolean, memberId: string | null = null) {
    super(message)
    this.name = 'MemberWorkflowError'
    this.memberCreated = memberCreated
    this.memberId = memberId
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function valueAsString(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

function parseMember(value: unknown): MemberRecord {
  if (!isRecord(value) || !valueAsString(value.member_id)) {
    throw new Error('The API returned an invalid member record.')
  }
  const rawStatus = value.status
  if (!['active', 'inactive', 'archived', 'pending'].includes(String(rawStatus))) {
    throw new Error('The API returned an invalid member status.')
  }
  const status = rawStatus as MemberStatus

  return {
    ...value,
    member_id: String(value.member_id),
    first_name: valueAsString(value.first_name),
    last_name: valueAsString(value.last_name),
    email: value.email ? String(value.email) : null,
    phone: value.phone ? String(value.phone) : null,
    status,
    user_id: value.user_id ? String(value.user_id) : null,
    branches: Array.isArray(value.branches)
      ? value.branches.filter(isRecord).map((branch) => ({
          ...branch,
          branch_id: valueAsString(branch.branch_id),
          branch_name: valueAsString(branch.branch_name),
        }))
      : [],
    departments: Array.isArray(value.departments)
      ? value.departments.filter(isRecord).map((department) => ({
          ...department,
          department_id: valueAsString(department.department_id),
          name: valueAsString(department.name),
        }))
      : [],
  }
}

function parseMemberArray(value: unknown): MemberRecord[] {
  if (!Array.isArray(value)) {
    throw new Error('The API returned an invalid member directory.')
  }
  return value.map(parseMember)
}

function parsePagination(value: unknown, requestedPage: number, requestedLimit: number) {
  if (!isRecord(value)) {
    throw new Error('The API response did not include member pagination metadata.')
  }
  const page = Number(value.page)
  const limit = Number(value.limit)
  const total = Number(value.total)
  const pages = Number(value.pages)
  if (
    !Number.isInteger(page) ||
    !Number.isInteger(limit) ||
    !Number.isInteger(total) ||
    !Number.isInteger(pages) ||
    page < 1 ||
    limit < 1 ||
    total < 0 ||
    pages < 1
  ) {
    throw new Error('The API returned invalid member pagination metadata.')
  }
  return { page: page || requestedPage, limit: limit || requestedLimit, total, pages }
}

export async function getMembers(filters: MemberFilters): Promise<MemberPage> {
  const params: Record<string, string | number> = {
    page: filters.page,
    limit: filters.limit,
  }
  if (filters.search.trim()) params.search = filters.search.trim()
  if (filters.status !== 'all') params.status = filters.status

  const response = await apiClient.get('/members', {
    headers: scopedRequestHeaders('tenant', filters.branchId),
    params,
  })
  const body: unknown = response.data
  const members = parseMemberArray(unwrapApiResponse(response))
  const pagination = parsePagination(
    isRecord(body) ? body.pagination : undefined,
    filters.page,
    filters.limit,
  )
  return { members, pagination }
}

export async function getMember(memberId: string, branchId: string): Promise<MemberRecord> {
  const response = await apiClient.get(`/members/show/${encodeURIComponent(memberId)}`, {
    headers: scopedRequestHeaders('tenant', branchId),
  })
  return parseMember(unwrapApiResponse(response))
}

export async function getMemberBranches(): Promise<
  { branch_id: string; name: string; status: string }[]
> {
  const response = await apiClient.get('/branches', {
    headers: scopedRequestHeaders('tenant'),
    params: { status: 'active' },
  })
  const value = unwrapApiResponse(response)
  if (!Array.isArray(value)) {
    throw new Error('The API returned an invalid branch list.')
  }
  return value.map((branch) => {
    if (!isRecord(branch) || !valueAsString(branch.branch_id)) {
      throw new Error('The API returned an invalid branch record.')
    }
    return {
      branch_id: String(branch.branch_id),
      name: valueAsString(branch.name),
      status: valueAsString(branch.status) || 'active',
    }
  })
}

export async function getMemberDepartments(): Promise<
  { department_id: string; name: string; status: string }[]
> {
  const response = await apiClient.get('/departments', {
    headers: scopedRequestHeaders('tenant'),
  })
  const value = unwrapApiResponse(response)
  if (!Array.isArray(value)) {
    throw new Error('The API returned an invalid department list.')
  }
  return value.map((department) => {
    if (!isRecord(department) || !valueAsString(department.department_id)) {
      throw new Error('The API returned an invalid department record.')
    }
    return {
      department_id: String(department.department_id),
      name: valueAsString(department.name),
      status: valueAsString(department.status) || 'active',
    }
  })
}

export async function createMember(input: NewMemberInput): Promise<MemberRecord> {
  const response = await apiClient.post(
    '/members',
    {
      first_name: input.first_name.trim(),
      last_name: input.last_name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      ...(input.date_of_birth ? { date_of_birth: input.date_of_birth } : {}),
    },
    { headers: scopedRequestHeaders('tenant', input.branchId) },
  )
  const data = unwrapApiResponse(response)
  const record = isRecord(data) && isRecord(data.member) ? data.member : data
  const crossTenantContactMatch =
    isRecord(data) && data.cross_tenant_contact_match === true
  let member: MemberRecord
  try {
    member = parseMember(record)
  } catch {
    throw new MemberWorkflowError(
      'The API accepted the member request but did not return a usable member ID. Check the directory before retrying.',
      true,
    )
  }

  member = { ...member, cross_tenant_contact_match: crossTenantContactMatch }

  try {
    if (input.branchId) {
      await assignMemberToBranch(member.member_id, input.branchId)
    }
    if (input.departmentId) {
      await updateMember(member.member_id, { department_id: input.departmentId }, input.branchId)
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'The association request failed.'
    throw new MemberWorkflowError(
      `Member ${member.first_name} ${member.last_name} was created, but an association could not be saved: ${detail}`,
      true,
      member.member_id,
    )
  }
  return member
}

export async function updateMember(
  memberId: string,
  payload: Record<string, unknown>,
  branchId: string,
): Promise<void> {
  await apiClient.put(`/members/update/${encodeURIComponent(memberId)}`, payload, {
    headers: scopedRequestHeaders('tenant', branchId),
  })
}

export async function assignMemberToBranch(
  memberId: string,
  branchId: string,
  isPrimary = false,
): Promise<void> {
  await apiClient.post(
    `/branches/assignMember/${encodeURIComponent(branchId)}`,
    { member_id: memberId, is_primary: isPrimary },
    { headers: scopedRequestHeaders('tenant', branchId) },
  )
}

export async function removeMemberFromBranch(memberId: string, branchId: string): Promise<void> {
  await apiClient.post(
    `/branches/removeMember/${encodeURIComponent(branchId)}`,
    { member_id: memberId },
    { headers: scopedRequestHeaders('tenant', branchId) },
  )
}

export interface BulkEmailInput { member_ids: string[]; subject: string; message: string }
export interface BulkSmsInput { member_ids: string[]; message: string }

export async function sendBulkMemberEmail(input: BulkEmailInput): Promise<unknown> {
  const response = await apiClient.post('/members/sendEmail', {
    member_ids: input.member_ids,
    subject: input.subject.trim(),
    message: input.message.trim(),
  }, { headers: scopedRequestHeaders('tenant') })
  return unwrapApiResponse(response)
}

export async function sendBulkMemberSms(input: BulkSmsInput): Promise<unknown> {
  const response = await apiClient.post('/members/sendSms', {
    member_ids: input.member_ids,
    message: input.message.trim(),
    request_id: crypto.randomUUID().replace(/-/g, ''),
  }, { headers: scopedRequestHeaders('tenant') })
  return unwrapApiResponse(response)
}
