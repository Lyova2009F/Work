/**
 * Security Rules verification harness covering the Dirty Dozen attack payloads
 * from security_spec.md. Used as documentation & rules validation reference.
 */
export const dirtyDozenCases = [
  {
    name: 'Privilege Escalation: non-admin writing admins/{uid}',
    path: '/admins/attackerUid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Ghost Field Shadow Write on Lead',
    path: '/leads/lead1',
    operation: 'create',
    payload: { isAdminApproved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Self-Paid Lead Fraud by Worker',
    path: '/leads/lead2',
    operation: 'create',
    payload: { adminStatus: 'paid', checkAmount: 500000, workerEarning: 100000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Worker Updating Own Check Amount or Status',
    path: '/leads/lead2',
    operation: 'update',
    payload: { adminStatus: 'paid', checkAmount: 200000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Cross-Worker Lead Spoofing',
    path: '/leads/lead3',
    operation: 'create',
    payload: { workerId: 'worker_B' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Cross-Worker PII Snooping',
    path: '/leads',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Access Grant Enumeration',
    path: '/accessGrants',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Session Hijacking via mismatched codeHash',
    path: '/workerSessions/user1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unverified Email Admin Spoof',
    path: '/settings/commission',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'ID Poisoning with invalid characters',
    path: '/calls/bad$id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Timestamp Forgery on Call Create',
    path: '/calls/call1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Chat Impersonation as Admin by Worker',
    path: '/messages/msg1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
];
