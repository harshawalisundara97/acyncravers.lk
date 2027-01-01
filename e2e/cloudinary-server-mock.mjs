// Loaded into the E2E Next.js server (start-server.mjs). Stands in for Cloudinary's Admin API, which the server asks
// for the stored size of each upload; the browser's side is mocked in cloudinary-mock.ts.
import { CLOUDINARY } from "./e2e-env.mjs";

const realFetch = globalThis.fetch;
const RESOURCES = `https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/resources/`;

globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  return url.startsWith(RESOURCES) ? Response.json({ bytes: 68 }) : realFetch(input, init);
};
