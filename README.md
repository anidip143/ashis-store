# Ashis's Store

Fresh Groceries, Delivered to Your Doorstep.

A React and Express grocery storefront backed by MongoDB. The sample catalogue includes 36 Indian groceries across 12 categories, with local product photography, INR pricing, weights and inventory.

## Publish the working store

This repository includes a Render Blueprint in `render.yaml`. Render serves the built React website, admin dashboard and Express API at one HTTPS address. MongoDB Atlas stores the database separately. GitHub stores the source code. GitHub Pages prohibits using its hosting for an e-commerce business.

1. Create a MongoDB Atlas cluster and a database user with read/write access to the `ashis_store` database. Obtain the Node.js connection URI and specify `/ashis_store` before the query string. Percent-encode special characters in the database password when including it in a URI.
2. Use [Deploy to Render](https://render.com/deploy?repo=https://github.com/anidip143/ashis-store) to create the service from this repository. The Blueprint requests `MONGODB_URI`, `ADMIN_EMAIL` and a new `ADMIN_PASSWORD` (12–72 bytes). Enter these in Render's private environment settings. Render generates the JWT secret.
3. In the Render service's Connect menu, find its outbound IP ranges. Add these ranges to the Atlas project network access list, then deploy or retry the service. Use the same region for the web service and database where available.
4. Once the service is healthy, open its `https://…onrender.com` address. The shop is at `/`, admin at `/admin` and deliveries at `/deliveries`. Sign in with the admin credentials supplied to Render.

The first hosted startup inserts the sample catalogue and creates the admin account, then records completion in MongoDB. Future restarts skip initialization, preserving deleted products and existing store changes. The local development database is separate. Local customer accounts, orders and settings are not uploaded by this deployment.

The Blueprint selects the free instance for an initial preview and disables automatic deployments. Free instances sleep after inactivity and may take about a minute to wake. For a store taking real orders, select an appropriate always-on plan in Render after reviewing its price. All phones must open the hosted HTTPS address to share delivery locations across devices.

Source references: [Render Blueprint specification](https://render.com/docs/blueprint-spec), [Render free instance limitations](https://render.com/docs/free), [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Run on your computer

Use Node.js 22.12 or newer and npm. Run these commands from the project root. In Windows PowerShell, use `npm.cmd` if the machine blocks npm's PowerShell script.

```sh
npm ci
npm run setup
npm run build
npm run local
```

Open [the local store](http://127.0.0.1:5000). The local launcher starts a real single-node MongoDB replica set, prepares the sample catalogue and serves the built frontend and API together. The first run may download a MongoDB binary. Local development data lives in the ignored `.local-db/store/` directory. Stop the launcher with Ctrl+C. Rebuild the frontend after editing it, or use the hot-reload workflow below.

Setup generates a private JWT signing secret and a random development admin password in `backend/.env`. Read the `ADMIN_EMAIL` and `ADMIN_PASSWORD` values there, then use the normal Login screen to open the [admin dashboard](http://127.0.0.1:5000/admin). Setup preserves an existing environment file. You can also copy `backend/.env.example` to `backend/.env` and supply your own values before seeding.

## Development with hot reload

1. Install dependencies and run setup as above.
2. For a local database, run `npm run db:dev` in a dedicated terminal. This starts a persistent development replica set on port 27017 using `.local-db/`. Alternatively, configure a MongoDB Atlas connection or your own replica set in `MONGODB_URI`. MongoDB transactions require a replica set or sharded cluster.
3. In a second terminal run `npm run seed`, then `npm run dev`.
4. Open [the Vite development server](http://127.0.0.1:5173). It forwards `/api` requests to Express on port 5000. Stop the quick-start server first to release that port.

Individual commands are `npm run dev -w frontend` for Vite, `npm run dev -w backend` for Express watch mode, and `npm run seed -w backend` to load the sample data. The quick-start and hot-reload database directories are separate.

## Configuration

| Variable in backend/.env | Purpose |
| --- | --- |
| MONGODB_URI | MongoDB connection string for regular server and seed commands. The quick-start launcher uses its own local database. |
| JWT_SECRET | Private signing key of at least 32 characters. Setup generates a random value. |
| ADMIN_EMAIL, ADMIN_PASSWORD | Development admin credentials used by the seed script. Supply both to create an administrator. Password length must be at least 12 characters and at most 72 UTF-8 bytes. |
| PORT | Express HTTP port, default 5000. Update the Vite proxy target if changing the API port during development. |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET | Optional Razorpay test credentials. The key ID must start with `rzp_test_`. |
| GOOGLE_CLIENT_ID | Optional Google OAuth **Web application** client ID. Enables Continue with Google. The public ID is fetched from the backend at runtime; no Google client secret or frontend environment variable is needed. |

The seed preserves existing matching catalogue records, settings and passwords. Customer registration always creates a customer role. The seed refuses to promote an existing customer account by email.

In **Admin → Store settings**, enter the shop's actual phone, email, street address and social profile URLs. The footer displays the contact channels you configure. Default delivery PIN codes are 700001, 700002 and 700003. The sample minimum order is ₹99, delivery costs ₹30, and orders of ₹499 or more qualify for free delivery. All three amounts and the PIN list are editable.

## Shopping and fulfilment

### Enable Continue with Google

The login and registration screen supports Google's official sign-in button. It stays hidden until `GOOGLE_CLIENT_ID` is configured, so password login continues working without Google setup.

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/clients), create or select a project, and complete the Branding setup using your store name and support email. Choose the appropriate Audience (External for public shoppers). If the app is in Testing, add your own Google account under Test users. Follow any publishing or verification steps shown by Google before opening it to all shoppers. Only the basic email, profile and OpenID identity information is used.
2. In **Clients → Create client**, choose **Web application**. Add `https://ashis-store-zwxf.onrender.com` under **Authorized JavaScript origins**, without a path or trailing slash. Add your custom domain's origin if you later use one. This implementation uses a popup and JavaScript callback, so it needs no authorized redirect URI.
3. For local testing, also add `http://localhost`, `http://localhost:5000` and `http://localhost:5173`. Open the app using `localhost` when testing Google sign-in.
4. Copy the **Client ID** ending in `.apps.googleusercontent.com`. Set `GOOGLE_CLIENT_ID` in Render's service **Environment**, then save and redeploy. For local development put the same variable in `backend/.env` and restart the backend. Do not copy a client secret into the frontend or repository.
5. Open `/login` and choose **Continue with Google**. New Google users become customers. Returning Google users reuse their existing wishlist, addresses and orders. Sign out and sign in again to check the real Google flow.

Existing password users, including the owner and delivery staff, first sign in with their password, then open **Your Profile** and use the Google button to connect the Google account with the same email. Email matching alone never links or promotes accounts. Existing passwords remain valid after linking. Google-only accounts sign in with Google and do not have a store password.

The API verifies Google's signature, audience, issuer, expiry, verified email and a one-use, browser-bound nonce. Challenges expire after ten minutes and are removed from MongoDB by a TTL index. Provider credentials are never stored. Google account IDs are stored privately to recognize returning users. HTTPS, secure HttpOnly cookies and same-site cookies protect the hosted flow. If the Google popup is closed, email sign-in remains available; if loading or verification fails, the user can retry.

If Google reports `origin_mismatch` or an invalid client, check that the exact origin in the address bar is registered on the same Web application client, then wait for Google's configuration to propagate. Browser blockers must allow `accounts.google.com/gsi/` to load the official button. See [Google's setup instructions](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [server token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

- Browse or search the catalogue, filter by category and maximum price, sort results, inspect product details and save a wishlist. The cart persists in browser storage. Wishlists, addresses and orders belong to the signed-in customer.
- Checkout validates the mobile number, address, PIN, minimum order, product availability and stock on the API. The server reads current prices and calculates the merchandise subtotal, discount, delivery charge and final payable amount. Order creation and inventory deductions share a transaction. A checkout reference prevents duplicate orders on retries.
- Cash on Delivery is the default. To try a COD order, add a 1 kg bag of Aged Basmati Rice and use a sample delivery PIN.
- Customers can see their order confirmation, history and latest status. The orders screen refreshes every 30 seconds. Admins advance orders through Pending, Confirmed, Packed, Out for Delivery and Delivered. Cancelling an eligible open order restores its reserved stock. Delivered orders contribute to dashboard revenue and bestseller ranking. Featured catalogue order breaks sales ties.
- Admins manage categories, prices, descriptions, inventory and images. Images can use an existing local `/images/filename.jpg` path or an HTTPS image URL. Product images and fonts ship with the site.
- Manage real shop data and delivery coverage before opening the store to customers. Sample prices and inventory are development data.

### Optional Razorpay test checkout

Add both test keys, enable automatic capture in the Razorpay test account and restart Express. Checkout then offers the Razorpay window with the payment methods enabled for that account. The server creates the gateway order using its calculated amount. It verifies the HMAC signature, gateway order association, amount, INR currency and captured status before marking an order paid.

Closing the payment window leaves a pending order with reserved stock. Customers can resume in My Orders. This is a test-mode integration. Automated expiry, refund handling and asynchronous webhook reconciliation are outside this implementation. An order linked to a gateway payment requires reconciliation before cancellation. Use COD for the basic storefront.

## Project layout

```text
frontend/
  public/images/       Hero and product photography
  src/
    main.jsx           Routing and application shell
    store.jsx          Axios, authentication, cart and catalogue context
    components.jsx     Navigation, cards, fields and shared controls
    pages/             Catalogue, account, cart, checkout, orders and admin
    styles.css         Inter typography, Tailwind and responsive layouts
backend/
  src/
    controllers/       Catalogue queries and product writes
    middleware/        Authentication, role checks and error responses
    models/            Users, categories, products, addresses, orders and settings
    routes/            Account, order and admin REST endpoints
    services/          Server pricing, inventory transactions and fulfilment
    utils/             Input validation
    app.js             Express application and production frontend hosting
    server.js          Database connection and HTTP startup
    seed.js            Catalogue and environment-configured admin provisioning
  test/                Real MongoDB integration tests with Supertest
shared/catalog.js      Sample categories and products
```

## API overview

### Delivery tracking

During an active delivery, buyers can open **My Orders → Track order → Share my live location** and grant browser location permission. The buyer and store owner see the latest buyer reading with a purple marker and timestamp. The blue courier marker shows the owner's position when the owner is delivering personally, or the assigned staff member's position on a staff delivery. Closing the map stops new readings. **Stop sharing and remove my location** removes the buyer's last reading. Delivery completion or cancellation clears both live locations.

At checkout use **Add delivery pin** to tap the delivery entrance on the map or allow a one-time GPS reading. The street address still works on its own. Buyers open **My Orders → Track order** to see the drop-off pin and last courier update.

Owners use **Admin → Deliveries** to create staff logins and assign an active order to themselves or a rider. Mark the order **Packed** in Admin → Orders. On the assigned person's phone, open the delivery map, choose **Start delivery and share location**, and allow GPS. Staff sign in through the normal login page and see their assigned deliveries. Sharing can be paused or resumed. Marking the order delivered, cancelling it or reassigning it clears the previous courier position.

The map checks for updates every five seconds and displays the timestamp of the latest GPS fix. Keep the delivery screen open on the phone. For separate physical devices, serve the application on a shared HTTPS URL. Localhost works for testing on one device. Leaflet loads map tiles from OpenStreetMap over the internet; loading tiles reveals the displayed map area to the tile provider.

| Access | Endpoints |
| --- | --- |
| Public | GET /api/products, /api/products/:id, /api/categories, /api/settings, /api/serviceability/:pin |
| Public authentication | POST /api/auth/register, /api/auth/login |
| Google authentication | GET /api/auth/google (configuration and browser challenge), POST /api/auth/google (verified sign-in), POST /api/auth/google/link (authenticated account linking) |
| Customer | GET/PATCH /api/me, PUT /api/me/wishlist/:id, GET/POST /api/addresses, PUT/DELETE /api/addresses/:id |
| Checkout | POST /api/orders/quote, POST /api/orders, GET /api/orders |
| Online test payments | POST /api/orders/:id/payment, POST /api/orders/:id/verify |
| Admin reports | GET /api/admin/overview, /api/admin/orders, /api/admin/customers |
| Admin operations | POST/PUT/DELETE products and categories under /api/admin, PATCH /api/admin/orders/:id, PUT /api/admin/settings |

Use `Authorization: Bearer <JWT>` on authenticated endpoints. Admin APIs recheck the account role in MongoDB. Product listing accepts `q`, `category` (ID), `maxPrice` and `sort` (priceAsc, priceDesc or name). Prices are integer rupees. Errors return the applicable HTTP status and a JSON message.

## Verification and production build

```sh
npm run lint
npm test
npm run build
```

Tests launch an isolated temporary MongoDB replica set. They cover registration and login, admin access, product management, delivery eligibility, authoritative checkout pricing, idempotent order creation, inventory restoration and competing checkouts. They do not use your store database or payment credentials.

For deployment, configure a persistent MongoDB replica set and environment variables on a Node host, install with `npm ci`, run `npm run build`, seed the intended catalogue once, then run `npm start -w backend`. Express serves `frontend/dist` and `/api` from one origin. Configure HTTPS on the host or reverse proxy, retain the database independently of code releases, and use private production credentials.

