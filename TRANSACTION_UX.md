# Transaction experience update

## What changed

The transaction flow now treats a transaction as a quick capture rather than a full data-entry form.

- The default path is amount → account → date/fee → save. Description and notes stay behind “Add a note or details”, while date and fees stay visible because they materially change the record.
- Date entry matches real life: Today and Yesterday are one tap away, and older transactions use a custom date picker. Dates are generated in local time so late-night entries do not shift unexpectedly.
- Expense and transfer entries expose an optional fee field with “Service charge” language, so M-Pesa, bank, and other transaction costs are easy to include and are sent as `transaction_cost`.
- Accounts use tappable chips, so users can see and select the right place for their money without opening a native select menu.
- Frequently used categories are available as optional one-tap chips. The existing category field remains available in the expandable details section.
- The save button is contextual: “Save expense”, “Save income”, or “Move money”. This reassures users about what will happen before they submit.
- The transactions view now shows an entry count, a calmer empty state, and a direct first-entry action.
- Existing API payloads and endpoints are unchanged. The backend was not modified because the current frontend API already supports the simplified flow with optional fields.

## Interaction principles

The design keeps the existing violet, mint, rose, and neutral palette. Motion is limited to short entrance and feedback transitions, with reduced-motion support preserved. Required information is kept visible, optional information is progressively disclosed, and the UI uses plain language instead of backend terms.

## Backend note

The requested `/home/mashallah/Desktop/BudgetFlow-Backend` directory was not present in the workspace during this update, so no backend changes were possible or necessary. The frontend continues to use the existing `POST /api/transactions/income`, `POST /api/transactions/expense`, and `POST /api/transactions/transfer` routes documented in `TRANSACTION_API_REFACTOR.md`.

## SMS automation direction

The current Vue/Vite web app cannot read a phone’s SMS inbox: browser security prevents access to device messages. The compatible path is to keep this frontend and API, package the Vue app as an Android APK with a thin Android bridge, and add a native SMS receiver that forwards only opted-in, recognized messages to the existing transaction API. The parser should start with a review queue rather than silently creating transactions, showing amount, fee, date, account, and raw-message provenance before the user confirms. This preserves trust and avoids duplicate or misread M-Pesa messages.
