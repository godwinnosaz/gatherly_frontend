import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const structureQueryKey = ['organization-structure'] as const

export interface Branch {
  branch_id: string
  name: string
  slug: string
  address: string | null
  location: string | null
  region_id: string | null
  status: string
  [key: string]: unknown
}

export interface Region {
  region_id: string
  name: string
  code: string | null
  description: string | null
  status: string
  [key: string]: unknown
}

export interface Department {
  department_id: string
  name: string
  description: string | null
  leader_id: string | null
  leader_member_id: string | null
  status: string
  [key: string]: unknown
}

export interface Member {
  member_id: string
  user_id: string | null
  first_name: string
  last_name: string
  email: string | null
  [key: string]: unknown
}

export type StructureMutation =
  | { type: 'create-branch'; payload: Record<string, unknown> }
  | { type: 'update-branch'; id: string; payload: Record<string, unknown> }
  | { type: 'deactivate-branch'; id: string }
  | { type: 'create-region'; payload: Record<string, unknown> }
  | { type: 'update-region'; id: string; payload: Record<string, unknown> }
  | { type: 'archive-region'; id: string }
  | { type: 'assign-region-branch'; id: string; branchId: string }
  | { type: 'remove-region-branch'; id: string; branchId: string }
  | { type: 'create-department'; payload: Record<string, unknown> }
  | { type: 'update-department'; id: string; payload: Record<string, unknown> }
  | { type: 'deactivate-department'; id: string }
  | { type: 'assign-branch-leader'; id: string; userId: string }
  | { type: 'remove-branch-leader'; id: string; userId: string }
  | { type: 'assign-region-supervisor'; id: string; userId: string }
  | { type: 'remove-region-supervisor'; id: string; userId: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stringValue(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

function entityArray<T>(value: unknown, idKey: string, label: string): T[] {
  if (!Array.isArray(value)) {
    throw new Error(`The API returned an invalid ${label} list.`)
  }
  return value.map((item) => {
    if (!isRecord(item) || !stringValue(item[idKey])) {
      throw new Error(`The API returned an invalid ${label} record.`)
    }
    return item as T
  })
}

async function getTenantData<T>(path: string, params?: Record<string, unknown>): Promise<T> {
  const response = await apiClient.get(path, {
    headers: scopedRequestHeaders('tenant'),
    params,
  })
  return unwrapApiResponse(response)
}

async function postTenantData<T = unknown>(
  path: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  const response = await apiClient.post(path, payload, {
    headers: scopedRequestHeaders('tenant'),
  })
  return unwrapApiResponse(response)
}

export async function getBranches(status = 'all'): Promise<Branch[]> {
  const value = await getTenantData<unknown>('/branches', { status })
  return entityArray<Branch>(value, 'branch_id', 'branch')
}

export async function getBranch(id: string): Promise<Branch> {
  const value = await getTenantData<unknown>(`/branches/show/${encodeURIComponent(id)}`)
  if (!isRecord(value) || !stringValue(value.branch_id)) {
    throw new Error('The API returned an invalid branch.')
  }
  return value as Branch
}

export async function getRegions(): Promise<Region[]> {
  const value = await getTenantData<unknown>('/regions')
  return entityArray<Region>(value, 'region_id', 'region')
}

export async function getRegion(id: string): Promise<Region & { branches?: Branch[]; supervisors?: unknown[] }> {
  const value = await getTenantData<unknown>(`/regions/show/${encodeURIComponent(id)}`)
  if (!isRecord(value) || !stringValue(value.region_id)) {
    throw new Error('The API returned an invalid region.')
  }
  return value as Region & { branches?: Branch[]; supervisors?: unknown[] }
}

export async function getDepartments(): Promise<Department[]> {
  const value = await getTenantData<unknown>('/departments')
  return entityArray<Department>(value, 'department_id', 'department')
}

export async function getMembers(): Promise<Member[]> {
  const value = await getTenantData<unknown>('/members', {
    status: 'active',
    page: 1,
    limit: 250,
  })
  return entityArray<Member>(value, 'member_id', 'member').map((member) => ({
    ...member,
    user_id: member.user_id ? String(member.user_id) : null,
    first_name: stringValue(member.first_name),
    last_name: stringValue(member.last_name),
    email: member.email ? String(member.email) : null,
  }))
}

export async function getBranchUsers(id: string): Promise<Record<string, unknown>[]> {
  const value = await getTenantData<unknown>(`/branches/users/${encodeURIComponent(id)}`)
  return entityArray<Record<string, unknown>>(value, 'user_id', 'branch leader')
}

export async function getRegionSupervisors(id: string): Promise<Record<string, unknown>[]> {
  const value = await getTenantData<unknown>(`/regions/supervisors/${encodeURIComponent(id)}`)
  if (!Array.isArray(value)) {
    throw new Error('The API returned an invalid regional leadership list.')
  }
  return value.filter(isRecord)
}

export async function runStructureMutation(mutation: StructureMutation): Promise<void> {
  switch (mutation.type) {
    case 'create-branch':
      await postTenantData('/branches', mutation.payload)
      return
    case 'update-branch':
      await postTenantData(`/branches/update/${encodeURIComponent(mutation.id)}`, mutation.payload)
      return
    case 'deactivate-branch':
      await postTenantData(`/branches/delete/${encodeURIComponent(mutation.id)}`)
      return
    case 'create-region':
      await postTenantData('/regions', mutation.payload)
      return
    case 'update-region':
      await postTenantData(`/regions/update/${encodeURIComponent(mutation.id)}`, mutation.payload)
      return
    case 'archive-region':
      await postTenantData(`/regions/delete/${encodeURIComponent(mutation.id)}`)
      return
    case 'assign-region-branch':
      await postTenantData(`/regions/assign-branches/${encodeURIComponent(mutation.id)}`, {
        branch_ids: [mutation.branchId],
      })
      return
    case 'remove-region-branch':
      await postTenantData(`/regions/remove-branch/${encodeURIComponent(mutation.id)}`, {
        branch_id: mutation.branchId,
      })
      return
    case 'create-department':
      await postTenantData('/departments/create', mutation.payload)
      return
    case 'update-department':
      await postTenantData(`/departments/update/${encodeURIComponent(mutation.id)}`, mutation.payload)
      return
    case 'deactivate-department':
      await postTenantData(`/departments/delete/${encodeURIComponent(mutation.id)}`)
      return
    case 'assign-branch-leader':
      await postTenantData(`/branches/assignUser/${encodeURIComponent(mutation.id)}`, {
        user_id: mutation.userId,
        scope: 'manager',
      })
      return
    case 'remove-branch-leader':
      await postTenantData(`/branches/removeUser/${encodeURIComponent(mutation.id)}`, {
        user_id: mutation.userId,
      })
      return
    case 'assign-region-supervisor':
      await postTenantData(`/regions/assign-supervisor/${encodeURIComponent(mutation.id)}`, {
        user_id: mutation.userId,
        role: 'regional_supervisor',
      })
      return
    case 'remove-region-supervisor':
      await postTenantData(`/regions/revoke-supervisor/${encodeURIComponent(mutation.id)}`, {
        user_id: mutation.userId,
      })
  }
}
