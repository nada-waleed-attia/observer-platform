<!-- EDIT BY NADA: This document records the deliberately unimplemented integration boundary for the Admin ticket-preparation UI. -->
# Admin-created support tickets: backend handoff

<!-- EDIT BY NADA: Document the Development-only local simulation separately from the still-unconnected backend integration. -->
In Development mode, the Admin wizard creates a synthetic ticket in browser-local storage. Take Ownership and the following workflow steps update that local simulation only. They do not call the ticket API, modify server-side JSON, or send notifications or device commands. This is test data, not a live ticket or verified backend integration.

An approved backend integration must accept: authenticated admin identity, `customerAccountId`, selected eligible `unitIds`, title, description, and priority. It must independently verify that the caller is an admin, that every unit belongs to the selected customer, and that every unit is currently offline for **more than** 24 hours with a valid known status. The backend—not the browser—must create the ticket, set lifecycle/audit data, and decide whether notifications are delivered.
