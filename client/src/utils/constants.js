export const ROLES = {
  ADMIN: 'ADMIN',
  POD_LEAD: 'POD_LEAD',
  EMPLOYEE: 'EMPLOYEE',
};

export const ROLE_LABELS = {
  ADMIN: 'Operations Admin',
  POD_LEAD: 'Pod Lead',
  EMPLOYEE: 'Employee',
};

export const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: 'LayoutDashboard', roles: ['ADMIN', 'POD_LEAD', 'EMPLOYEE'] },
  { path: '/employees', label: 'Employees', icon: 'Users', roles: ['ADMIN', 'POD_LEAD'] },
  { path: '/brands', label: 'Brands', icon: 'Building2', roles: ['ADMIN', 'POD_LEAD'] },
  { path: '/processes', label: 'Processes', icon: 'Workflow', roles: ['ADMIN'] },
  { path: '/pods', label: 'Pods & Teams', icon: 'Layers', roles: ['ADMIN', 'POD_LEAD'] },
  { path: '/assignments', label: 'Assignments', icon: 'GitBranch', roles: ['ADMIN', 'POD_LEAD'] },
  { path: '/working-rules', label: 'Working Rules', icon: 'SlidersHorizontal', roles: ['ADMIN'] },
  { path: '/leaves-holidays', label: 'Leaves & Holidays', icon: 'CalendarOff', roles: ['ADMIN', 'POD_LEAD', 'EMPLOYEE'] },
  { path: '/generate-roster', label: 'Generate Roster', icon: 'Wand2', roles: ['ADMIN'] },
  { path: '/roster-calendar', label: 'Roster Calendar', icon: 'CalendarDays', roles: ['ADMIN', 'POD_LEAD', 'EMPLOYEE'] },
  { path: '/conflicts', label: 'Conflicts & Alerts', icon: 'AlertTriangle', roles: ['ADMIN', 'POD_LEAD'] },
  { path: '/reports', label: 'Reports', icon: 'BarChart3', roles: ['ADMIN', 'POD_LEAD'] },
  { path: '/settings', label: 'Settings', icon: 'Settings', roles: ['ADMIN', 'POD_LEAD', 'EMPLOYEE'] },
];
