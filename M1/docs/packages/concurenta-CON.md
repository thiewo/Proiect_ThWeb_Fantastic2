# Pachetul arhitectural CON — Concurență și consistență

## Problemă
Prevenirea supra-rezervării (overselling) și a biletelor duplicate atunci când mai mulți utilizatori trimit cereri simultane sau când confirmarea se suprapune cu expirarea rezervării.

## Mecanism implementat
1. Tranzacții SQLite cu `transactionType: 'IMMEDIATE'` și `PRAGMA busy_timeout = 5000`.
2. Expirare inline a rezervărilor `PENDING` depășite înainte de calculul capacității disponibile.
3. Update condiționat (`WHERE id = :id AND status = 'PENDING' AND expiresAt > :now`) la confirmare și anulare.
4. Constrângere `UNIQUE` pe `tickets.reservationId` la nivel de bază de date.
5. Maparea conflictelor de concurență la `409 Conflict` (`INSUFFICIENT_CAPACITY`, `RESERVATION_EXPIRED`, `CONCURRENT_MODIFICATION`).

## Verificare reproductibilă
`node --test tests/reservations-concurrency.test.js`
- 20 cereri concurente pe un eveniment cu capacitate 5: exact 5 reușesc (`201`/rezultat valid), exact 15 primesc `409`.
- Confirmare simultană cu expirare: nu produce bilete duplicate și păstrează starea consistentă.
