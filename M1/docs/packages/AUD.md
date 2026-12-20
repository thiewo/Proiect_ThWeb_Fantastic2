# Pachetul arhitectural AUD — Audit și trasabilitate

## Problemă
Reconstrucția completă și de necontestat a istoricului unui bilet și al rezervării aferente.

## Mecanism implementat
1. Tabelul `audit_logs` este *append-only* (`updatedAt: false`, fără endpointuri `PUT`/`PATCH`/`DELETE`).
2. Funcția `logAuditEvent` cere obligatoriu `transaction`, astfel încât nicio tranziție de stare (`RESERVATION_CREATED`, `RESERVATION_CONFIRMED`, `RESERVATION_EXPIRED`, `RESERVATION_CANCELLED`, `TICKET_ISSUED`) nu se salvează fără intrarea corespunzătoare în audit.
3. Endpoint protejat pentru organizatori: `GET /api/audit/tickets/:ticketId` reconstruiește cronologic toate acțiunile din viața rezervării și a biletului.

## Verificare reproductibilă
`node --test tests/audit.test.js`
