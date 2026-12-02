# Cooper STU3 Records Explorer

A read-only, browser-based Epic SMART on FHIR app for reviewing your own Cooper records. The original Cooper app and its browser checkpoint stay separate.

## Connect

1. Serve the repository root over HTTPS. For GitHub Pages, select the main branch and root folder.
2. Open the exact HTTPS redirect registered for your public Epic STU3 client.
3. Enter that client ID under **Connection settings**. The app uses SMART discovery and authorization code with PKCE.
4. Select **Run Complete Search** or an individual module, then sign in through Cooper. Availability depends on the patient session, granted access and the server's capability statement.
5. Use **Inspect responses** to review returned HTTP status and OperationOutcome details. Attachments and raw export downloads are available from the investigation controls.

## Review a surgery

In **Surgical team & patient identifiers**, enter the surgery date, known encounter CSNs, and one staff name or exact Practitioner reference per line. Review saved records after the pull, or import a compatible JSON snapshot first. An exact name can return multiple Practitioner entries. The review includes original patient names and identifier objects, practitioner identifiers, encounter links, status, timestamps, and the JSON path of each staff reference. Display-name matches are labeled separately. A record matches the surgery filter if a recorded timestamp or linked encounter matches the date, or a linked encounter has a specified CSN.

The app keeps connection preferences, saved responses and review filters in browser storage. The access token stays in memory. Downloaded exports contain private records. This repository publishes app source only.
