# WhatsApp template — completion notification

The citizen completion notice (PRD §6.8) goes out over WhatsApp through Fast2SMS,
and Fast2SMS only sends **approved templates**, never free text. This is the one
template the project needs; create it once in the Fast2SMS panel
(WhatsApp Manager → Templates → Create), wait for **Approved**, then copy its
**Message ID** into `WHATSAPP_MESSAGE_ID` and the sending number's
**Phone Number ID** into `WHATSAPP_PHONE_NUMBER_ID` in `backend/.env`.

## Template to create

| Field | Value |
|---|---|
| Name | `complaint_completed` |
| Category | Utility |
| Language | English |
| Header | none |
| Footer | `Civic Complaint Platform` |

**Body** (copy exactly):

```
Municipal Corporation update: your complaint {{1}} has been marked completed.

Outcome: {{2}}

Thank you for helping improve the city.
```

**Sample values** (the panel asks for these to review the template):

- `{{1}}` → `CMP-7F3A91C2`
- `{{2}}` → `The street light on Gandhi Road has been replaced and tested.`

## How the API fills it

`app/services/notifications.py` → `send_whatsapp(to_phone, body, variables)` sends
`variables_values` as `{{1}}|{{2}}` (pipe-separated, in template order). The
completion route passes the complaint reference (`CMP-XXXXXXXX`) and the admin's
completion note. Values are flattened to one line and stripped of `|`, so a
multi-line note can never break the variable order.

The department overdue alert (PRD §6.7) does **not** use WhatsApp — it goes to
the department by dashboard row, email and SMS.

## Until the template is approved

`WHATSAPP_MESSAGE_ID` stays empty and the adapter writes
`failed — WhatsApp provider not configured.` to `notification_log`; completion
still succeeds and the email/voice channels are unaffected.
