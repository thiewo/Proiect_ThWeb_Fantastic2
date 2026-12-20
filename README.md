# Proiect – Rezervări și bilete la evenimente

Aplicație web full-stack pentru gestionarea evenimentelor și rezervarea temporară a locurilor de către studenți, dezvoltată cu focus pe **consistență la concurență (CON)** și **auditabilitate completă (AUD)**.

În etapa curentă (**M2 – Backend și teste**), API-ul REST, persistența în SQLite, autentificarea/autorizarea pe roluri (`student` și `organizer`), regulile critice de business și scenariile de concurență/audit sunt implementate.

## Tehnologii folosite
- JavaScript (module ECMAScript), Node.js LTS (verificat cu Node 24)
- Express 5 pentru API REST HTTP/JSON
- Sequelize + SQLite pentru persistență și tranzacții
- React + Vite pentru interfața SPA
- `node:test` pentru teste automate

## Cerințe
- Node.js LTS și npm

## Configurare și instalare
1. Instalează dependențele:
```bash
npm install
## Organizarea proiectului
- `server/` – API Express, modele Sequelize/SQLite, securitate, evenimente, rezervări, audit și script de seed
- `tests/` – teste automate de persistență, concurență și audit
- `docs/` – cerințe, reguli, schemă, contract API, ADR-uri și documentația pachetelor CON/AUD
- `client/` – scheletul interfeței React + Vite (va fi integrat complet în etapa M3)

## Stadiu actual (M2)
- Backend, persistență, autentificare/autorizare pe roluri și regulile critice **CON + AUD** sunt implementate.
- Integrarea completă a interfeței SPA (M3), testele E2E și testele de încărcare/capacitate urmează în etapa finală.
