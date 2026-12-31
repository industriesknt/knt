export type Role = 'owner' | 'admin' | 'finance' | 'workshop' | 'merch' | 'member' | 'storage_customer'

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Administrator',
  finance: 'Finance manager',
  workshop: 'Workshop manager',
  merch: 'Merchandise manager',
  member: 'Member',
  storage_customer: 'Storage customer',
}

export const ROLE_ORDER: Role[] = ['owner', 'admin', 'finance', 'workshop', 'merch', 'member', 'storage_customer']

export type Permission =
  | 'finance.view' | 'finance.edit' | 'finance.approve'
  | 'rent.view' | 'rent.edit'
  | 'workshop.view' | 'workshop.edit'
  | 'merch.view' | 'merch.edit'
  | 'members.view' | 'members.edit'
  | 'records.delete'
  | 'settings.edit'

/** Mirrors public.role_permissions in the database. The database is the authority. */
const MATRIX: Record<Role, Permission[]> = {
  owner: ['finance.view','finance.edit','finance.approve','rent.view','rent.edit','workshop.view','workshop.edit','merch.view','merch.edit','members.view','members.edit','records.delete','settings.edit'],
  admin: ['finance.view','finance.edit','finance.approve','rent.view','rent.edit','workshop.view','workshop.edit','merch.view','merch.edit','members.view','members.edit','settings.edit'],
  finance: ['finance.view','finance.edit','finance.approve','rent.view','rent.edit','members.view'],
  workshop: ['workshop.view','workshop.edit','members.view'],
  merch: ['merch.view','merch.edit','finance.view','members.view'],
  member: ['workshop.view','merch.view'],
  storage_customer: [],
}

export function can(role: Role | undefined, permission: Permission): boolean {
  if (!role) return false
  return MATRIX[role].includes(permission)
}
