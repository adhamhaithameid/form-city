# **FormCity — Product, System Design & Architecture**

Yes. **FormCity can become a real product, attract a real audience, and make a strong portfolio project for both Software Engineering and Product Design.** But I would approach it as a product, not simply a 3D visualization experiment.

The most important architectural distinction is this:

> You can build a website with no server that you own, no traditional backend, and almost all data processing happening in the browser. However, persistent sharing between different people still requires the shared data to live somewhere — unless users exchange files directly.

That means your goal should be **zero self-managed infrastructure and minimal backend responsibilities**, rather than promising that no infrastructure exists at all.

My recommendation is to make FormCity a *local-first, serverless, shareable data-visualization platform*. I'll break down what that means, what to build, and how to validate whether people actually need it.

## **1. Define the product before choosing the architecture**

I see the product as:

**Turn spreadsheets and survey results into interactive, explorable data cities that people can understand and share.**

The product has three distinct experiences:

1. **Creator:** Imports a spreadsheet or connects a data source, configures the questions, and generates a city.
2. **Viewer:** Opens a shared link and explores the same dataset without needing an account.
3. **Collaborator:** Gets permission to edit or contribute to the dataset, depending on the sharing settings.

The 3D city is the product's distinctive presentation layer. The underlying product is actually a data-import, transformation, visualization, and sharing platform.

That distinction matters: if the 3D experience is impressive but users cannot understand the results quickly, the product will struggle to retain them.

## **2. Can it work without a backend?**

There are three realistic approaches. They solve different problems.

**A. Completely local**

No backend

Users import CSV/XLSX files. The browser processes and stores everything locally using browser storage. Sharing happens by exporting a file and sending it to someone else.

Advantages

- No application database or server-side data processing.
- Strong privacy story: data can remain on the user's device.
- Very low infrastructure costs.

  Limitations
- A share link cannot independently retrieve the dataset.
- Different people do not automatically see updates.
- Browser storage can be cleared or lost.

**B. User-hosted data**

My recommendation for an early MVP

The user keeps the data in Google Sheets, a public CSV URL, or another supported source. FormCity reads it in the browser and generates the visualization locally.

Advantages

- FormCity does not need to store the original data.
- The source owner controls the data and its permissions.
- A shared FormCity page can point to the same source.

  Limitations
- The source must allow access from the browser.
- Public links may expose data to anyone who has access to them.
- Refreshing the visualization depends on the external source.

**C. Serverless shared storage**

Best long-term architecture

The browser uploads and reads data directly from managed object storage. A small serverless function handles permissions and creates secure upload/download links. The actual processing and 3D rendering remain client-side.

Advantages

- Permanent shareable links.
- Multiple people can access the same snapshot.
- You avoid operating a traditional application server.
- Your own backend does not need to process every row or render every city.

  Limitations
- Storage and bandwidth still have costs.
- Authentication, permissions, and link management need careful design.
- Serverless functions still count as backend logic, even if you do not manage servers.

**The key idea:** do not send the spreadsheet to your application server, process it there, and send the rendered result back. Let the browser do the work.

For example:

- User A imports a 10 MB spreadsheet.
- Their browser parses it and generates the city.
- They publish a snapshot to shared storage.
- User B opens the published link.
- User B downloads the snapshot and renders the city on their own device.

Your application distributes the data; visitors' devices do the computation.

## **3. The architecture I would actually build**

I would choose a **Cloudflare-based architecture** for the long-term product, with a local-first development path.

## **Recommended architecture**

**FormCity Web Application**

Static frontend · SvelteKit · TypeScript · Threlte

Runs on the visitor's device

**Data engine**

CSV/XLSX parsing, normalization, aggregation, validation

Client-side

**Visualization engine**

3D city, 2D charts, table view, interactions

Client-side

Only when publishing or opening a shared dataset

**Cloudflare infrastructure**

**R2**

Stores published snapshots

**D1**

Stores dataset metadata and share permissions

**Cloudflare Worker**

Small API for publishing, authorization, share links and temporary upload/download URLs

### **Responsibilities of each part**

| Component          | Responsibility                                           |
| ------------------ | -------------------------------------------------------- |
| SvelteKit          | Application, routing, pages and UI                       |
| Threlte / Three.js | 3D city rendering                                        |
| TypeScript         | Data models and business logic                           |
| Web Workers        | Heavy file parsing and data processing off the UI thread |
| IndexedDB          | Local projects, imported files and caching               |
| Cloudflare Workers | A tiny serverless API                                    |
| Cloudflare R2      | Shared dataset snapshots                                 |
| Cloudflare D1      | Dataset metadata and sharing permissions                 |
| GitHub Actions     | Automated testing and deployment                         |

Cloudflare Workers can serve static assets alongside dynamic functions, so you do not need a conventional always-running application server. Cloudflare also documents free static asset requests on Pages, although dynamic function invocations and other services have their own limits and pricing. New Cloudflare projects are now directed toward Workers for this type of deployment.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.cloudflare.com\&sz=32)

Cloudflare Pages docs+2



R2 is particularly interesting here: its published pricing documentation lists no internet egress charges, although storage and operations are still chargeable.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.cloudflare.com\&sz=32)

Cloudflare Workers docs



### **How sharing would work**

Imagine I create a survey about university students' experiences.

1. **Import**

   The browser reads the Excel file and validates its columns.
2. **Process**

   The browser converts the rows into normalized question and answer statistics.
3. **Publish**

   The browser requests a publishing authorization from the Worker, then uploads the snapshot directly to R2 using a temporary signed URL.
4. **Generate link**

   FormCity creates a shareable URL associated with the published snapshot.
5. **Open**

   Another person visits the URL, downloads the snapshot from storage, and renders the city locally.
6. **Update**

   The owner publishes a new version. The same share page can point to the latest version, while historical versions remain available if configured.

**Important architectural decision**

The Worker must not proxy the actual spreadsheet upload or download. It should authorize the operation and issue the temporary URL. The browser communicates directly with R2.

Cloudflare documents this exact direct-upload pattern, including CORS requirements and the security implications of signed URLs.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.cloudflare.com\&sz=32)

Cloudflare R2 docs+2



There is one important distinction between two sharing models:

- **Snapshot sharing:** Everyone views exactly the same published version.
- **Live sharing:** Everyone views the latest version of a source that keeps changing.

I would build snapshot sharing first. It is more predictable, easier to secure, and easier to test. Live Google Sheets synchronization can come later.

Also, never put the R2 secret credentials in your frontend. A presigned URL is a temporary permission, not a permanent storage credential.

## **4. The data architecture**

This is arguably more important than the 3D engine.

Do not make the 3D city your data model. Make it one of several ways to visualize a dataset.

I would separate the application into four layers:

**1. Data Sources**

CSV · Excel · Google Sheets · JSON · Clipboard · Future APIs

**2. Normalization Engine**

Columns · Questions · Answers · Types · Missing values · Validation

**3. Analytics Engine**

Counts · Percentages · Frequencies · Distributions · Aggregations

**4. Visualization Engine**

3D City

Charts

Tables

Why is this important?

Suppose you eventually add a completely different visualization, perhaps a galaxy, a building complex, or a geographical map. You should not need to rewrite your CSV parser, permissions, or analytics engine.

### **Suggested data model**

I would start with these entities:

| Entity            | Purpose                                             |
| ----------------- | --------------------------------------------------- |
| Dataset           | The main project and its metadata                   |
| DataSource        | Where imported data originally came from            |
| Snapshot          | An immutable version of the dataset                 |
| Section           | A district or grouping of questions                 |
| Question          | A question or spreadsheet column                    |
| AnswerOption      | A selectable answer or category                     |
| Aggregation       | Counts, percentages and other statistical summaries |
| ShareLink         | A link with a defined access level                  |
| CityConfiguration | Camera, layout, colors and visualization settings   |

Example:

```
interface Dataset {
  id: string;
  title: string;
  description?: string;
  ownerId?: string;
  visibility: "private" | "unlisted" | "public";
  currentSnapshotId?: string;
}

interface Snapshot {
  id: string;
  datasetId: string;
  version: number;
  storageKey: string;
  schemaVersion: number;
  createdAt: string;
  contentHash: string;
}

interface Question {
  id: string;
  sectionId: string;
  title: string;
  type: "single-choice" | "multiple-choice" | "text" | "number";
  responseCount: number;
  answers: AnswerOption[];
}

interface AnswerOption {
  id: string;
  label: string;
  count: number;
  percentage: number;
}
```

These are conceptual starting types, not a finished production schema.

### **A particularly important decision: Do you need to store individual responses?**

My recommendation is **not by default**.

Process the original file in the browser and publish aggregated statistics.

For example, instead of publishing 10,000 individual responses, you could publish:

```
{
  "question": "Preferred programming language",
  "totalResponses": 500,
  "answers": [
    { "label": "JavaScript", "count": 250 },
    { "label": "Python", "count": 150 },
    { "label": "C++", "count": 100 }
  ]
}
```

This is smaller, safer to share, and much easier to render.

Keep original responses local by default. Let users explicitly choose to publish raw responses where there is a legitimate need and appropriate consent.

For free-text responses, don't turn every individual answer into a building. Start with repeated phrases, keyword frequency, and clearly labeled themes. More advanced semantic clustering can be an optional later feature.

## **5. UX and product experience**

This is where I think FormCity can become much more interesting than a normal dashboard.

I would design three separate user journeys.

### **Creator journey**

[Spreadsheet Import Wizard 🪄 by Josep ✦ Jane & Rosello for Jane & Rosello on Dribbble](https://images.openai.com/static-rsc-4/2XUBXBlKpZI3CbsEYaHdd0tqlRoS1aOXX9FSQ3sh-h2in7l1KVY2v1v07vBlBLUqWBXROA4BzM9MlMH05shbxA1xgbbkdqhvZ_9W-PtuAujeRFGZX7K7TIk8bJI1XbO6ns_CIcpqWUbMT5kUvplGtSAdFomy_s-weEO_KgUa4Vo?purpose=inline)

[dribbble.com](https://dribbble.com/shots/20817906-Spreadsheet-Import-Wizard?utm_source=chatgpt.com)

1. Landing page: "Turn your data into a city."
2. Create a project.
3. Import CSV, Excel, paste data, or connect Google Sheets.
4. Preview and map columns to questions.
5. Configure the city layout.
6. Generate the city.
7. Explore statistics and customize the presentation.
8. Publish and copy the sharing link.

**One important UX choice:** do not make users build a form before they can use the product.

Support Google Forms exports and Excel files from day one. The form builder can be a later product module.

### **Viewer journey**

[Shadcn UI Kit: Boilerplates & Templates Product (2026) - ShinyLaunch](https://images.openai.com/static-rsc-4/SDI6hRoygYKju6wQkUhd9m6YZwKfdBRm7RR091BRukKNusy2tRWmtnfQqVR5hLG3wLj_qvx-_Bjgf5FrDsmwxGXrkJeHYuQhxdvUk8Ci8pBqLkkZ20SVztkCeL9Lg774boIIm3tLSepT_D_1_QLaMsHmdKehJVh5hAjh3dp3N-U?purpose=inline)

[shinylaunch.com](https://shinylaunch.com/product/shadcn-ui-kit?utm_source=chatgpt.com)

The viewer opens a link and immediately understands what the dataset is about.

They should be able to:

- Rotate and zoom into the city.
- Select a district.
- Select a building/question.
- Inspect answer distributions.
- Search for a specific question.
- Switch to charts or tables.
- Copy a link to a specific question.
- Download permitted data or export a report.

The viewer should not be required to register.

### **Collaborator journey**

A collaborator receives an invitation or a shared link, opens the dataset, and gets the permissions assigned to them.

I would introduce three permissions:

| Role        | Permissions                                                 |
| ----------- | ----------------------------------------------------------- |
| Viewer      | Explore and read                                            |
| Editor      | Change configuration and publish new versions               |
| Contributor | Submit or add data, without changing the city configuration |

Notice that *sharing a dataset* and *collaboratively editing a dataset* are two different features.

I would build read-only sharing first, then controlled editing. Real-time multi-user editing is a significantly more complex problem involving synchronization, concurrent changes, conflict resolution, and authorization.

### **Mobile and accessibility**

I would not make the entire product dependent on 3D.

Use this approach:

[SuperMap iEarth | SuperMap-iEarth](https://images.openai.com/static-rsc-4/c_czGnNGX0gO3geRy26J24OOxDlIalOR28JAjXbHJQT_6UOWGaqa6FjVBT8mvQPx47QeGBxgsTPDHqqQVD-BKwEAHq93UnFlCFQwpWAmx2MOhYDR_-A2FNESzvz4M4U_N-s3QjMQJA5ZtICxKUfao3K2QwEp9lOU2pq9mouI0u4?purpose=inline)

**Desktop**

Full interactive 3D experience, camera movement, detailed panels.

[Analytics Mobile Admin Dashboard UI by Omar Faruk on Dribbble](https://images.openai.com/static-rsc-4/x-mPp3f9M20Y6Q2wCRoFHem7EtvyezmJ4aD6LboBQzkKmAqNWrwiCM1DmKz-K0CsQ6k652hClkWASNvSShL8UM3IhTDDpyZprDQpqXez8ucjSVqCjukxp4C0MijSFGltEH8qO8t1DP2i4O-eTTlTwjaQJtRktzFd4RKyNxR487w?purpose=inline)

**Mobile**

Simplified city, touch-friendly question cards, charts and tables.

On low-end devices, the user should be able to switch to a lightweight 2D mode. Also provide keyboard navigation, readable labels, reduced-motion support, sufficient contrast, and an accessible equivalent to the canvas.

## **6. Design system**

I would create a proper design system before building multiple screens.

Not just colors and buttons. It needs to cover both the application UI and the visualization language.

### **A. Application design system**

My suggested visual direction:

**Modern, calm, data-oriented, and slightly futuristic.**

Not a gaming interface. The 3D experience should feel like a professional data platform.

| Category        | Recommendation                                        |
| --------------- | ----------------------------------------------------- |
| Typography      | Inter + a suitable Arabic font if Arabic is supported |
| Layout          | 8px spacing system                                    |
| Radius          | 8px / 12px / 16px                                     |
| Surfaces        | Neutral backgrounds with subtle elevation             |
| Primary color   | A distinctive blue or indigo                          |
| Semantic colors | Success, warning, danger, information                 |
| Motion          | Subtle transitions with reduced-motion alternatives   |
| Density         | Comfortable and compact modes                         |

### **B. Visualization design system**

This is an entirely different layer.

You need to define:

- City geometry and building proportions.
- District boundaries.
- Building states.
- Selection and hover states.
- Camera positions and movement.
- Lighting and shadows.
- Answer-category colors.
- Labels and information panels.
- Loading and empty states.
- Low-performance rendering modes.

For example, the visual metaphor should be consistent:

## **The FormCity visual language**

[3D Cartoon Modern City](https://images.openai.com/static-rsc-4/5SnHve_I8TjhJuzd1jj9DBAu7iPSYkCZ6QnTYH4d59frHvx4K9ewU1HRXfnMlc8Tqq9WgVrugQcCukDeQoH6pNxx3aeD8AK-FtOiQqLHysPGp9VUA8C8sTTrOGtvCHTR9Xw0qxlPYXjBWfMqRj6ecINhPrF7OC1kODH8WJyuAXxiqM_bNulONJBpZz8nftsK?purpose=inline)

| **City**                | Complete dataset                                      |
| ----------------------- | ----------------------------------------------------- |
| **District**            | Survey section or question group                      |
| **Building**            | Question or data column                               |
| **Apartments / towers** | Possible answers or categories                        |
| **Building height**     | Response count or percentage, with a consistent scale |
| **Building color**      | Answer category or data classification                |

Be careful with visual encoding. If a building's height represents percentage, all comparable questions should use a consistent scale. Do not let a visually impressive city accidentally misrepresent the statistics.

I would also define a separate rendering specification so the visualization is reusable with different themes.

## **7. Frontend engineering and performance**

Your 3D engine will probably become one of the most technically challenging parts.

### **Recommended frontend stack**

| Technology                                 | Use                              |
| ------------------------------------------ | -------------------------------- |
| SvelteKit                                  | Application framework            |
| TypeScript                                 | Type safety                      |
| Tailwind CSS                               | Styling                          |
| Bits UI or accessible component primitives | Interface components             |
| Three.js                                   | 3D rendering                     |
| `@threlte/core`                            | Svelte integration with Three.js |
| `@threlte/extras`                          | Additional 3D utilities          |
| Zustand-like store or Svelte stores        | Shared UI/data state             |
| PapaParse                                  | CSV parsing                      |
| ExcelJS or SheetJS                         | Excel parsing                    |
| IndexedDB                                  | Local persistence                |
| Vitest                                     | Unit testing                     |
| Playwright                                 | End-to-end testing               |

One important detail: use the current `@threlte/core` and related packages, not the older standalone `threlte` npm package. The current documentation describes Threlte as the Svelte component layer for Three.js.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://threlte.vercel.app\&sz=32)

Threlte+2



### **Component architecture**

I would organize the frontend around product domains:

```
src/
├── lib/
│   ├── core/
│   │   ├── dataset/
│   │   ├── normalization/
│   │   ├── analytics/
│   │   ├── snapshots/
│   │   └── permissions/
│   │
│   ├── features/
│   │   ├── import/
│   │   ├── city-editor/
│   │   ├── city-viewer/
│   │   ├── sharing/
│   │   └── collaboration/
│   │
│   ├── components/
│   │   ├── ui/
│   │   ├── charts/
│   │   └── layout/
│   │
│   ├── visualization/
│   │   ├── engine/
│   │   ├── scenes/
│   │   ├── buildings/
│   │   ├── camera/
│   │   └── materials/
│   │
│   ├── storage/
│   │   ├── local/
│   │   └── remote/
│   │
│   └── workers/
│       ├── csv.worker.ts
│       ├── excel.worker.ts
│       └── analytics.worker.ts
│
└── routes/
    ├── /
    ├── /create/
    ├── /dashboard/
    ├── /editor/[id]/
    └── /explore/[shareId]/
```

These are suggested module boundaries, not a requirement to create every folder immediately.

### **Performance strategy**

A 3D visualization can become expensive, especially when a dataset contains thousands of responses.

I would use:

**InstancedMesh:** Render thousands of repeated buildings or blocks without creating a separate draw call for every object.

**Level of detail:** Show less detail when the camera is far away, and more detail when the user zooms in.

**Culling:** Avoid rendering objects outside the camera's view.

**Web Workers:** Parse and aggregate large files away from the main UI thread.

**Lazy loading:** Don't load the 3D engine on pages that do not need it.

**Progressive rendering:** Show the important city structure first, then populate additional details.

**Performance fallback:** Switch to simplified geometry or 2D when the device struggles.

The target is not to display the maximum number of buildings possible. It is to make the experience feel responsive and understandable.

## **8. Backend and serverless responsibilities**

Even though I recommend doing almost all the work in the frontend, I would not eliminate backend logic completely once sharing is introduced.

There are responsibilities that should not be trusted to the browser alone.

| Responsibility                        | Where                            |
| ------------------------------------- | -------------------------------- |
| Parse CSV and Excel                   | Browser                          |
| Calculate statistics                  | Browser                          |
| Render 3D                             | Browser                          |
| Save private working drafts           | IndexedDB                        |
| Publish snapshots                     | Browser → R2 directly            |
| Generate signed upload URLs           | Worker                           |
| Generate signed private download URLs | Worker                           |
| Manage share permissions              | Worker + D1                      |
| Manage authentication                 | Later, managed identity provider |
| Real-time collaboration               | Later, synchronization service   |

### **What about Google Sheets?**

You can support public Google Sheets without implementing a full authentication backend, provided the sheet is accessible to the visitor's browser.

For private Sheets, Google Identity Services supports obtaining access tokens in the browser and making requests to Google APIs. Its token model requires the user to be present again when a new token is needed. Google's authorization-code model is recommended when you need more secure longer-lived access and background synchronization, and that requires a backend endpoint.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.google.com\&sz=32)

Google for Developers+2



That gives you a useful progression:

1. CSV and Excel imports.
2. Public Google Sheets URLs.
3. User-authorized private Google Sheets.
4. Automatic background synchronization.

### **Alternative: Supabase**

I would consider Supabase if you want to develop faster and don't want to build your own permissions system.

It allows frontend applications to access the database directly using a publishable key, provided you configure Row Level Security correctly. Secret and service-role keys must never be exposed in frontend code.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://supabase.com\&sz=32)

Supabase Docs+2



My decision would be:

- Cloudflare R2 + Workers + D1 for the more storage-oriented, serverless architecture.
- Supabase for faster authentication, database operations, and collaboration features.

I would not introduce both systems into the MVP. Pick one architecture and keep the system coherent.

## **9. Security and privacy**

This product will receive spreadsheets containing potentially sensitive information. That makes security a core product requirement, not something to add later.

Here are the security decisions I would establish from the beginning.

| Risk                          | Mitigation                                                |
| ----------------------------- | --------------------------------------------------------- |
| Private spreadsheet exposed   | Do not publish raw data by default                        |
| Unauthorized editing          | Permission checks and separate viewer/editor capabilities |
| Guessable share links         | Cryptographically random share tokens                     |
| Leaked temporary URLs         | Short expiry and limited operations                       |
| Exposed API credentials       | Secrets restricted to server-side Worker                  |
| Malicious uploaded files      | File validation, size limits, safe parsing                |
| Spreadsheet formula injection | Treat imported cell values as untrusted data              |
| XSS through answers           | Never render user-provided content as trusted HTML        |
| Accidental public publishing  | Explicit publishing confirmation and visibility warnings  |
| Abuse and excessive requests  | Rate limiting, quotas and storage limits                  |

### **A security model I recommend**

Start with three visibility options:

- **Private:** Only the owner can access it.
- **Unlisted:** Anyone with the sharing link can view it.
- **Public:** It can be discovered through a public gallery or search.

An unlisted URL is not a security boundary for confidential information. Anyone receiving it can forward it.

For more sensitive datasets, implement authenticated permissions and consider client-side encryption. With end-to-end encryption, the service stores ciphertext rather than readable source data, but the encryption key must be managed carefully, and losing it can make the data unrecoverable.

Also, avoid publishing email addresses, personal identifiers, or individual responses unintentionally. Even aggregate statistics can expose individuals when groups are small.

**One important decision:** the first version should publish aggregated statistics, not original response files. This significantly reduces the amount of sensitive information you need to handle.

## **10. DevOps and deployment**

I would avoid Kubernetes, Docker-based microservices, and a traditional VPS for this product at the beginning.

You don't need that operational complexity.

**Proposed development workflow**

**GitHub Repository**

Feature branches and pull requests

**GitHub Actions**

Lint → Type-check → Unit tests → E2E tests → Build

**Preview**

A preview deployment for each pull request.

**Production**

Production deployment after approval and merging.

**Monitoring and observability**

Errors and frontend performance

Product usage and conversion analytics

Security events and access monitoring

### **Tools**

| Tool               | Purpose                          |
| ------------------ | -------------------------------- |
| GitHub             | Version control and issues       |
| GitHub Actions     | CI/CD                            |
| Cloudflare Workers | Hosting and serverless functions |
| Cloudflare R2      | Data snapshots                   |
| Cloudflare D1      | Metadata                         |
| Sentry             | Frontend error tracking          |
| PostHog            | Product analytics                |
| Playwright         | Browser testing                  |
| Vitest             | Unit testing                     |

I would measure frontend performance, file-processing time, failed imports, publishing failures, and share-page loading times.

One privacy rule for monitoring: never send spreadsheet contents, user answers, full private share tokens, or OAuth access tokens to analytics tools.

## **11. Business analysis: Is there an actual market?**

Yes, there is a plausible audience. But we need to be realistic about the competition and the difference between a cool idea and a product people repeatedly use.

Your product sits between three categories:

1. Survey and form platforms.
2. Data visualization platforms.
3. Interactive storytelling and presentation tools.

### **Existing alternatives**

[How to Create a Google Form: The Ultimate Mastery Guide (2026)](https://images.openai.com/static-rsc-4/EyD1kGZzWpXbOtkcPwO1sWU0Izz_mSf-lWjbqNQ0bvXAiz4jMoMIoAc2cxX_puzBXRMppn2DLN5eCAFydX3hlGmkKstMAj1i33lj3uEE7__EU3l9geTCDfB0xAGo2VQsYHeAK6BFaiklkMNbgpXbz46uRw-HdJWDg53Wy0X0H-g?purpose=inline)

**Google Forms**

Creates forms and already provides response summaries and charts. Your advantage would be a more immersive and shareable results experience.

[Google Forms](https://www.google.com/forms/about/?utm_source=chatgpt.com)



[image](https://www.google.com/s2/favicons?domain=https://support.google.com\&sz=32)

Google Docs Editors Help+1



[Visualize survey data | Flourish](https://images.openai.com/static-rsc-4/nOHOOXMMv8sVbQd5k_RBzd2kuT9SiDHb5JJrzrsITgPlG2MjDOOr11q6gK8-Oxq-f3RLR1eNx1E4BC5k6Kuz6gkWBjenhFqge993gPdI_L8rbTY0JdR5ET9KZ87Vwl5-P1U3SM_iLU_BcMN6UlPDyfJiN7nrSDfNBOaZdDmUEcs?purpose=inline)

**Flourish**

Creates interactive charts, maps, survey visualizations and shareable data stories.

[Flourish](https://flourish.studio/?utm_source=chatgpt.com)



[image](https://www.google.com/s2/favicons?domain=https://flourish.studio\&sz=32)

Flourish+1



[How to create a multiple columns chart | Datawrapper Academy](https://images.openai.com/static-rsc-4/caAUXaly4wp6-eUFUHJGddTFowRV5SnFIV3HhFCdvzKP9mAClcKPX0-XV_uc5quj3CN9wQkCcIHUo52PBN0tX5VSO-uNYCuOEF_YMIsrnEmlAUglHEJxO2Gno3WkTG0UhnA966WGSUTW_cDrTQ1FbN9cOacDO5Lg-oYAEJ9ampc?purpose=inline)

**Datawrapper**

A category competitor focused on clear, publishable visualizations and data storytelling.

[Datawrapper](https://www.datawrapper.de/?utm_source=chatgpt.com)

This means you are not inventing the need to visualize and share data. That need already exists. But a 3D city alone is not enough to beat these products.

Your differentiation should be:

- Automatic transformation of spreadsheet data into a visual world.
- A recognizable visualization metaphor that makes exploring results interesting.
- Very low setup effort.
- Shareable experiences that work without requiring viewers to sign up.
- A strong balance between visual appeal and actual analytical usefulness.

### **Who should be your first customers?**

I would not target absolutely everyone.

Start with these audiences:

| Audience                              | Problem FormCity solves               | Priority  |
| ------------------------------------- | ------------------------------------- | --------- |
| University students and researchers   | Presenting survey research results    | Very high |
| University clubs and event organizers | Sharing event feedback and polls      | Very high |
| Teachers and educators                | Presenting class surveys and results  | High      |
| NGOs and community organizers         | Communicating survey findings         | High      |
| UX researchers                        | Presenting user research findings     | High      |
| Small businesses                      | Presenting customer feedback          | Medium    |
| Marketing teams                       | Sharing campaign and audience surveys | Medium    |

My first target would be university researchers, clubs, and event organizers.

Why? You can reach these users more easily, get feedback quickly, observe their actual workflows, and find real datasets to test the product.

### **Business validation before building too much**

I would conduct 10–15 interviews with people who actually create surveys.

Do not start by asking whether they like your 3D city.

Ask:

- What do you currently use to collect responses?
- What happens after you receive the responses?
- How do you analyze them?
- How do you present them to other people?
- What is frustrating about your current process?
- Have you ever paid for a reporting or visualization tool?
- Would you share an interactive report with your audience?

Then give them a working prototype and observe whether they can upload a real dataset and understand the results without your assistance.

**The most important validation is whether people return with a second dataset.** Initial excitement is not the same as product-market fit.

## **12. Virality and product-led growth**

This is one of the most promising aspects of the idea.

A successful FormCity project should advertise FormCity naturally.

Think about this cycle:

**Creator imports a dataset**

**Publishes an interactive city**

**Shares link with 20, 100 or 1,000 people**

**Visitors explore the city**

**Visitors discover "Create your own city with FormCity"**

Some visitors become creators.

### **Features that support virality**

**1. Shareable public cities**

Every published city gets its own URL, a preview image, and a descriptive title.

**2. Embeddable cities**

A creator can embed a city into a website, blog, presentation, or university page.

**3. QR codes**

Useful for conferences, university events, workshops, and physical presentations.

**4. Social sharing**

Generate an attractive Open Graph preview when someone shares a city on WhatsApp, LinkedIn, or other platforms.

**5. Public gallery**

Creators can optionally submit their cities to a public discovery gallery. Do not automatically make uploaded datasets public.

**6. Downloadable visuals**

Allow users to export images, charts, and presentation-friendly summaries. These can also advertise the product.

I would include a subtle "Made with FormCity" attribution in free published cities.

But avoid making the viewer experience annoying with constant promotional banners.

### **Marketing strategy**

I would launch in this order:

| Channel                  | Strategy                                                |
| ------------------------ | ------------------------------------------------------- |
| University communities   | First users and feedback                                |
| LinkedIn                 | Show real before/after datasets                         |
| TikTok / Instagram Reels | Short videos of city transformations                    |
| Product Hunt             | Launch once the experience is polished                  |
| SEO                      | Target people searching for survey-result visualization |
| Research communities     | Showcase research reports and case studies              |
| Direct outreach          | Contact university clubs, educators and research teams  |

Your best marketing content will probably be demonstrations:

"Here is a boring Excel spreadsheet. Here is the same information transformed into an interactive city."

That is a much more convincing sales message than simply explaining what the product does.

## **13. Monetization and sales**

I recommend a freemium model.

Do not charge people just to try the core experience. Your product needs people to share it to grow.

**Free**

# **Free**

Acquisition and virality

- Local imports.
- Basic 3D city.
- Basic charts and tables.
- A limited number of published cities.
- Public share links.
- FormCity branding.

**Pro**

# **Paid subscription**

For researchers, creators and professionals

- More projects and larger datasets.
- Private sharing.
- Historical snapshots.
- Advanced analytics.
- Custom themes and branding.
- High-quality exports.
- No FormCity branding.

**Teams / Education**

# **Organization pricing**

For universities, organizations and businesses

- Shared workspaces.
- Multiple editors.
- Roles and access management.
- Collaboration.
- Organization branding.
- Team analytics and administration.

Potential additional revenue later: custom branded deployments, premium visualization templates, and enterprise integrations.

I would not sell user data or use submitted spreadsheets for advertising.

### **Sales strategy**

Start with self-service subscriptions.

Once you have evidence that organizations repeatedly use the product, you can approach universities, research groups, educational institutions, and agencies with team packages.

Do not spend time building an enterprise sales operation before you have a product that people regularly use.

## **14. Is this a strong CV project?**

Yes — potentially a very strong project

I actually think this project has more portfolio potential than another standard CRUD dashboard, provided you build the complete product rather than stopping at the 3D visualization.

You can demonstrate two different professional profiles through the same project.

### **As a Software Engineer**

You can demonstrate:

| Skill                   | Evidence from FormCity                                |
| ----------------------- | ----------------------------------------------------- |
| System Design           | Local-first and serverless architecture               |
| Frontend Engineering    | Complex state management and application structure    |
| Data Engineering        | CSV/XLSX parsing and normalization                    |
| Algorithms              | Statistical aggregation and spatial layout generation |
| Graphics Programming    | Three.js, WebGL and 3D rendering                      |
| Performance Engineering | Instancing, workers and level of detail               |
| Cloud Architecture      | Object storage, CDN and serverless functions          |
| Security                | Permissions, signed URLs and data privacy             |
| DevOps                  | CI/CD, automated testing and deployment               |
| Scalability             | Separating data computation from data distribution    |

### **As a Product Designer**

You can demonstrate:

| Skill                    | Evidence from FormCity                            |
| ------------------------ | ------------------------------------------------- |
| Product Discovery        | Interviewing actual survey creators               |
| Business Analysis        | Identifying the audience and their problems       |
| UX Research              | Testing import, exploration and sharing           |
| Information Architecture | Organizing datasets, questions and answers        |
| Design Systems           | Application components and visualization language |
| Interaction Design       | 3D navigation and exploration                     |
| Accessibility            | 2D alternatives and keyboard interactions         |
| Product Strategy         | MVP scope, prioritization and monetization        |
| Growth Design            | Sharing and viral acquisition mechanisms          |

### **What would make the project stand out?**

I would document it as a proper product case study, including:

1. The original problem and product hypothesis.
2. Competitive research and user interviews.
3. Personas, user journeys and information architecture.
4. Design system and high-fidelity Figma designs.
5. System architecture and technical decisions.
6. Implementation and deployment.
7. Security and performance considerations.
8. Real usability testing and product metrics.
9. Iterations based on real user feedback.

The most impressive part in an interview would be explaining *why* you chose a local-first architecture, how you separated computation from storage, and how you made a visually complex experience accessible.

# **15. The actual development roadmap**

I would divide this into six milestones. This prevents us from building everything simultaneously.

1. **Milestone 0 — Product definition**

   First priority
   - Product requirements document.
   - Business requirements.
   - User personas and journeys.
   - MVP scope.
   - Architecture decisions.
   - Initial design system foundations.
2. **Milestone 1 — Local-first MVP**
   - CSV and XLSX importing.
   - Clipboard import.
   - Data validation and mapping.
   - Analytics engine.
   - Interactive 3D city.
   - Charts and table view.
   - IndexedDB persistence.
   - Exportable `.formcity` project file.
3. **Milestone 2 — Sharing infrastructure**
   - Cloudflare Workers.
   - Cloudflare R2.
   - Cloudflare D1.
   - Publish snapshots.
   - Public and unlisted links.
   - Read-only visitor experience.
   - Version management.
4. **Milestone 3 — Integrations and accounts**
   - User authentication.
   - Private datasets.
   - Google Sheets integration.
   - Dataset ownership.
   - Permissions and revocation.
   - Automatic refresh.
5. **Milestone 4 — Collaboration**
   - Invite editors.
   - Add contributions.
   - Version history.
   - Concurrent editing where justified.
   - Organization workspaces.
6. **Milestone 5 — Growth and monetization**
   - Pricing and subscriptions.
   - Branding customization.
   - Public gallery.
   - Embed functionality.
   - SEO and marketing pages.
   - Usage analytics.
   - Team and education plans.

### **What I would deliberately postpone**

Do not build these in the first version:

- A complete Google Forms replacement.
- AI-powered analysis of every response.
- Real-time collaborative editing.
- Complex enterprise administration.
- Multiple 3D visualization themes.
- A complicated subscription and billing system.

These features could consume months without proving whether people actually want the core product.

## **16. How we measure success**

We need product metrics, not just GitHub stars or deployment status.

I would track the following:

| Metric                       | What it tells us                            |
| ---------------------------- | ------------------------------------------- |
| Import success rate          | Can people actually use their data?         |
| Time to first city           | How quickly does the product deliver value? |
| Publish conversion           | Do creators want to share their results?    |
| Views per published city     | Are cities being distributed?               |
| Viewer-to-creator conversion | Is the viral loop working?                  |
| Returning creators           | Is there ongoing value?                     |
| Rendering performance        | Is the 3D experience usable?                |
| Sharing failures             | Is the infrastructure reliable?             |

The two metrics I care about most initially are:

**Time to first visualization** and **percentage of creators who publish their first city**.

They measure whether your core experience is both useful and shareable.

# **17. My final architectural recommendation**

# **FormCity**

Local-first · Serverless · Interactive · Shareable

**Application**

SvelteKit + TypeScript

**3D engine**

Three.js + Threlte

**Data processing**

Browser + Web Workers

**Local persistence**

IndexedDB

**Hosting**

Cloudflare Workers

**Shared storage**

Cloudflare R2

**Metadata**

Cloudflare D1

**CI/CD**

GitHub Actions

## **No traditional server to maintain.**

Most computation happens in the browser. Serverless infrastructure handles only the operations that genuinely require shared storage and trusted authorization.

One final point: **I would not market FormCity as another Google Forms competitor.**

I would position it as:

> **FormCity — Your data, transformed into a world you can explore.**

Google Forms already collects responses. Excel already stores data. Flourish already produces visualizations. Your opportunity is to make understanding and sharing datasets an experience in itself.

I believe this is a legitimate product hypothesis with an identifiable audience. It is not yet proven product-market fit, and the 3D concept alone does not guarantee adoption. But it is absolutely substantial enough to become a real software product and an excellent Software Engineer + Product Designer portfolio project.

## **18. What should we do next?**

My recommendation is to create the actual **FormCity Product & Technical Blueprint** before writing more production code.

It should contain:

- Product Requirements Document (PRD).
- Business Requirements Document (BRD).
- Functional and non-functional requirements.
- User personas and user stories.
- Complete UX flows.
- Information architecture.
- Design system specification.
- System architecture diagram.
- Database and storage design.
- API contracts.
- Security threat model.
- DevOps and deployment plan.
- MVP backlog and acceptance criteria.
- Testing strategy.
- Monetization and go-to-market strategy.

This becomes our single source of truth throughout development.

**I would treat you as both the Product Owner and Product Designer, while we approach implementation with a Software Architect and Senior Software Engineer mindset.** We will make each architectural decision based on product value, cost, security, maintainability, and actual user needs — not simply because a technology is interesting.