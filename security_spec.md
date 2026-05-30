# Security Spec: QR Code Food Ordering Application

## 1. Data Invariants
- **MenuItem Integrity**: A menu item must have a positive name string (length 1 to 100), positive description string (length 0 to 500), positive price (greater than zero), positive quantity (greater than or equal to zero), and `ownerId` matching the creator's UID.
- **Table Integrity**: A table must have a name (length 1 to 50), references the actual creator `ownerId` matching the UID, and if an expiration timestamp is set, it must validate.
- **Order State Machine Transitions**: 
  - An order can only be created by anyone if status is initialized as `"pending"`.
  - The status can only be modified by the admin who owns that restaurant `ownerId`.
  - Authorized transitions are any of `"pending"` -> `"preparing"` -> `"ready"`. Once in a terminal state (e.g. ready), the client or admin cannot make arbitrary invalid state revisions.
  - `totalPrice` must be a positive number.
  - `createdAt` and `updatedAt` are immutable and verified using the server's lock timestamps.
- **Strict Tenant Separation**: Admins can only view, edit, or delete items they own (where `ownerId == auth.uid`).
- **Query Hardening**: Customers can query menu items specifically by the restaurant's `ownerId` retrieved from the scanned table, and can list orders filtering by their personal `customerId` stored securely in standard queries.

---

## 2. The "Dirty Dozen" Payloads

The following 12 malicious payloads or attempts designed to bypass security MUST return `PERMISSION_DENIED` at the Firestore firewall level:

1. **Unauthenticated Menu Corruption**: Guest tries to create or inject a menu item.
   - *Target*: `create` on `/menu_items/{itemId}` without `auth`.
2. **Admin Spoofing on Menu**: Admin tries to create a menu item with a different user's key in `ownerId`.
   - *Target*: `/menu_items/{itemId}` where `ownerId != auth.uid`.
3. **Invalid Price Poisoning**: Admin tries to save a menu item with negative or empty price values.
   - *Target*: `/menu_items/{itemId}` where `price = -100`.
4. **Invalid Name Overflow**: Inserting an empty or over 100-character name string into the database.
   - *Target*: `/menu_items/{itemId}` where `name = ""` or length > 100.
5. **Table ID Poisoning Injection**: Attacker injects a junk 2KB key as the Table ID to exhaust storage resources.
   - *Target*: `/tables/[MaliciousOverlongIdLengthGreater128]`
6. **Guest Hijacking of Table Specs**: Guest tries to delete or modify a Table's config.
   - *Target*: `update`/`delete` on `/tables/{tableId}` by a client without ownership metadata matching `ownerId`.
7. **Immediate "Ready" Bypass**: Customer submits a new order where status is pre-assigned as `"ready"` or `"preparing"`.
   - *Target*: `create` on `/orders/{orderId}` with `status = "ready"`.
8. **Malicious Order Hijacking**: Malicious client attempts to modify or transition an existing order created by another table.
   - *Target*: `update` on `/orders/{orderId}` to change items or price, bypass validation.
9. **Spamming Massive Orders**: Client tries to place an order with 200 items to cause a denial-of-wallet resource attack on the kitchen.
   - *Target*: `create` on `/orders/{orderId}` with an array size greater than 50 items.
10. **Timestamp Forgery**: Custom payload attempting to set artificial backward times (`createdAt`) to bypass timing.
    - *Target*: `create` on `/orders/{orderId}` where `createdAt = "1970-01-01"`.
11. **Admin Order Cross-Pollination**: Admin of Restaurant A tries to view or update orders belonging to Restaurant B's admin.
    - *Target*: `update`/`delete` on `/orders/{orderId}` where admin's UID doesn't match the order's `ownerId`.
12. **Blind Order Listing Scrape**: Active guest attempts to invoke a query scraping all orders across all tables in Firestore.
    - *Target*: `list` query on `/orders` without specifying their personal `customerId` filter.

---

## 3. The Test Specs Verification Plan

These tests demonstrate security boundaries under Zero-Trust rules. All conditions will be handled and resolved in the `firestore.rules` block.
