
### Mobile session/device management (Stage 64.7)
Mobile bearer sessions are validated against both the active CITIZEN user and the owned, non-revoked MobileDevice record. Revoking a device also revokes its associated mobile sessions. Mobile profile and device inventory endpoints return limited DTOs; mobile session-wide revocation is exposed only to the authenticated mobile citizen.
