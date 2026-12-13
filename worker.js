/*
============================================================
 BALAD PRIVATE SCHOOLS
 CONTROL001 WORKER
============================================================

 Firebase project:
 projectb-wetrending-space

 Dashboard endpoint:
 /staff-admin

 STAFF CODE SYSTEM
 -----------------
 Nursery & Primary:
 PRI001 - PRI050

 College:
 COL001 - COL050

 The dashboard may display the 50 available template
 positions in pages. The Worker does not require all 50
 to be created at once.

 STAFF ROLES
 -----------
 teacher
 class_teacher
 management
 other

 CLASS TEACHER
 -------------
 homeroom = Class Teacher Of

 A Class Teacher may ALSO teach:
 - other classes
 - other subjects

 STAFF ROW CONTROLS
 ------------------
 - reset password
 - activate
 - deactivate
 - assignment updates

============================================================
*/

const PROJECT_ID = "projectb-wetrending-space";
const INTERNAL_STAFF_DOMAIN = "@staff.balad.local";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400"
};


/* ============================================================
   RESPONSE
============================================================ */

function response(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...CORS
      }
    }
  );
}

function success(data = {}, status = 200) {
  return response(
    {
      success: true,
      ...data
    },
    status
  );
}

function failure(message, status = 400, extra = {}) {
  return response(
    {
      success: false,
      error: String(message),
      ...extra
    },
    status
  );
}


/* ============================================================
   HELPERS
============================================================ */

function envValue(env, key, fallback = "") {
  return String(
    env?.[key] ?? fallback
  )
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .replace(/^'(.*)'$/, "$1");
}

function bearerToken(request) {
  const header =
    request.headers.get("Authorization") || "";

  if (!header.toLowerCase().startsWith("bearer ")) {
    return "";
  }

  return header.slice(7).trim();
}

function cleanArray(value) {
  if (!Array.isArray(value)) return [];

  return [
    ...new Set(
      value
        .map(v => String(v ?? "").trim())
        .filter(Boolean)
    )
  ];
}

function normalizeRole(value) {
  const role =
    String(value || "teacher")
      .trim()
      .toLowerCase();

  if (role === "other staff") {
    return "other";
  }

  if (role === "class teacher") {
    return "class_teacher";
  }

  if (role === "subject teacher" || role === "subject_teacher") {
    return "teacher";
  }

  return role;
}

function normalizeSchool(value) {
  const school =
    String(value || "")
      .trim()
      .toLowerCase();

  if (
    school === "primary" ||
    school === "nursery" ||
    school === "nursery-primary"
  ) {
    return "primary";
  }

  if (
    school === "secondary" ||
    school === "junior" ||
    school === "senior" ||
    school === "junior secondary" ||
    school === "senior secondary" ||
    school === "balad comprehensive college" ||
    school === "college"
  ) {
    return "college";
  }

  return "";
}

function schoolPrefix(school) {
  return normalizeSchool(school) === "college"
    ? "COL"
    : "PRI";
}

function internalEmail(loginCode) {
  return (
    String(loginCode)
      .trim()
      .toLowerCase() +
    INTERNAL_STAFF_DOMAIN
  );
}

function slug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function randomCode(length = 10) {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const bytes =
    new Uint32Array(length);

  crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    n => chars[n % chars.length]
  ).join("");
}

function generatePassword(length = 14) {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

  const bytes =
    new Uint32Array(length);

  crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    n => chars[n % chars.length]
  ).join("");
}

function studentId() {
  return (
    "STU-" +
    Date.now().toString(36).toUpperCase() +
    "-" +
    randomCode(5)
  );
}

function resultAccessCode() {
  return "R" + randomCode(8);
}

function scanCode() {
  return (
    "BAL-STU-" +
    randomCode(10) +
    "-" +
    Date.now().toString(36).toUpperCase()
  );
}


/* ============================================================
   FIREBASE AUTH REST
============================================================ */

function firebaseAuthUrl(env, path) {
  const apiKey =
    envValue(env, "FIREBASE_API_KEY");

  return (
    "https://identitytoolkit.googleapis.com/v1/" +
    path +
    "?key=" +
    encodeURIComponent(apiKey)
  );
}

async function firebaseRequest(
  env,
  path,
  body
) {
  return fetch(
    firebaseAuthUrl(env, path),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );
}


/* ============================================================
   GOOGLE SERVICE ACCOUNT
============================================================ */

let googleTokenCache = {
  token: "",
  exp: 0
};

function base64Url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function utf8(value) {
  return new TextEncoder().encode(value);
}

function privateKeyBytes(pem) {
  const base64 =
    String(pem || "")
      .replace(
        /-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,
        ""
      );

  const raw = atob(base64);

  const output =
    new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }

  return output;
}

function serviceAccount(env) {

  if (
    envValue(
      env,
      "FIREBASE_SERVICE_ACCOUNT_JSON"
    )
  ) {

    try {
      return JSON.parse(
        envValue(
          env,
          "FIREBASE_SERVICE_ACCOUNT_JSON"
        )
      );
    }

    catch {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON."
      );
    }
  }

  const clientEmail =
    envValue(
      env,
      "FIREBASE_CLIENT_EMAIL"
    );

  const privateKey =
    String(
      env?.FIREBASE_PRIVATE_KEY || ""
    ).trim();

  if (!clientEmail || !privateKey) {

    throw new Error(
      "Firebase service account is not configured. Add FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY."
    );
  }

  return {
    client_email: clientEmail,
    private_key: privateKey.replace(
      /\\n/g,
      "\n"
    )
  };
}

async function googleAccessToken(env) {

  const now =
    Math.floor(Date.now() / 1000);

  if (
    googleTokenCache.token &&
    googleTokenCache.exp > now + 60
  ) {
    return googleTokenCache.token;
  }

  const sa =
    serviceAccount(env);

  const header =
    base64Url(
      utf8(
        JSON.stringify({
          alg: "RS256",
          typ: "JWT"
        })
      )
    );

  const payload =
    base64Url(
      utf8(
        JSON.stringify({
          iss: sa.client_email,
          scope:
            "https://www.googleapis.com/auth/cloud-platform",
          aud:
            "https://oauth2.googleapis.com/token",
          iat: now,
          exp: now + 3600
        })
      )
    );

  const key =
    await crypto.subtle.importKey(
      "pkcs8",
      privateKeyBytes(sa.private_key),
      {
        name:
          "RSASSA-PKCS1-v1_5",
        hash: "SHA-256"
      },
      false,
      ["sign"]
    );

  const signature =
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      key,
      utf8(
        header +
        "." +
        payload
      )
    );

  const assertion =
    header +
    "." +
    payload +
    "." +
    base64Url(
      new Uint8Array(signature)
    );

  const result =
    await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded"
        },
        body:
          "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer" +
          "&assertion=" +
          encodeURIComponent(assertion)
      }
    );

  const data =
    await result
      .json()
      .catch(() => ({}));

  if (
    !result.ok ||
    !data.access_token
  ) {

    throw new Error(
      data.error_description ||
      data.error ||
      "Unable to obtain Google service-account access token."
    );
  }

  googleTokenCache = {
    token: data.access_token,
    exp:
      now +
      Number(
        data.expires_in || 3600
      )
  };

  return data.access_token;
}


/* ============================================================
   FIRESTORE
============================================================ */

function firestoreUrl(
  env,
  path = ""
) {

  const projectId =
    envValue(
      env,
      "FIREBASE_PROJECT_ID",
      PROJECT_ID
    );

  return (
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(projectId) +
    "/databases/(default)/documents/" +
    path
  );
}

function firestoreValue(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return {
      nullValue: null
    };
  }

  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values:
          value.map(
            firestoreValue
          )
      }
    };
  }

  if (typeof value === "boolean") {
    return {
      booleanValue: value
    };
  }

  if (typeof value === "number") {

    if (Number.isInteger(value)) {
      return {
        integerValue:
          String(value)
      };
    }

    return {
      doubleValue: value
    };
  }

  if (typeof value === "object") {
    return {
      mapValue: {
        fields:
          firestoreFields(value)
      }
    };
  }

  return {
    stringValue:
      String(value)
  };
}

function firestoreFields(object) {

  const fields = {};

  for (
    const [key, value]
    of Object.entries(
      object || {}
    )
  ) {

    fields[key] =
      firestoreValue(value);
  }

  return fields;
}

function firestoreOne(value) {

  if (!value) return null;

  if (
    "stringValue" in value
  ) {
    return value.stringValue;
  }

  if (
    "booleanValue" in value
  ) {
    return value.booleanValue;
  }

  if (
    "integerValue" in value
  ) {
    return Number(
      value.integerValue
    );
  }

  if (
    "doubleValue" in value
  ) {
    return value.doubleValue;
  }

  if (
    "nullValue" in value
  ) {
    return null;
  }

  if (value.timestampValue) {
    return value.timestampValue;
  }

  if (value.arrayValue) {
    return (
      value.arrayValue.values || []
    ).map(
      firestoreOne
    );
  }

  if (value.mapValue) {
    return firestoreObject(
      value.mapValue.fields || {}
    );
  }

  return null;
}

function firestoreObject(fields = {}) {

  const result = {};

  for (
    const [key, value]
    of Object.entries(fields)
  ) {

    result[key] =
      firestoreOne(value);
  }

  return result;
}

function firestoreDocumentToObject(
  document
) {

  const id =
    document.name
      ? document.name
          .split("/")
          .pop()
      : "";

  return {
    id,
    ...firestoreObject(
      document.fields || {}
    )
  };
}

async function firestoreRequest(
  env,
  method,
  path,
  body = null
) {

  const token =
    await googleAccessToken(env);

  const options = {
    method,
    headers: {
      "Content-Type":
        "application/json",
      Authorization:
        "Bearer " + token
    }
  };

  if (body !== null) {
    options.body =
      JSON.stringify(body);
  }

  const result =
    await fetch(
      firestoreUrl(env, path),
      options
    );

  const text =
    await result.text();

  let data = {};

  try {
    data =
      text
        ? JSON.parse(text)
        : {};
  }

  catch {
    data = {
      raw: text
    };
  }

  if (!result.ok) {

    throw new Error(
      data?.error?.message ||
      data?.error ||
      `Firestore request failed (${result.status})`
    );
  }

  return data;
}

async function listDocuments(
  env,
  collection
) {

  const documents = [];

  let pageToken = "";

  do {

    const params =
      new URLSearchParams();

    params.set(
      "pageSize",
      "300"
    );

    if (pageToken) {
      params.set(
        "pageToken",
        pageToken
      );
    }

    const data =
      await firestoreRequest(
        env,
        "GET",
        encodeURIComponent(
          collection
        ) +
        "?" +
        params.toString()
      );

    documents.push(
      ...(data.documents || [])
        .map(
          firestoreDocumentToObject
        )
    );

    pageToken =
      data.nextPageToken || "";

  } while (pageToken);

  return documents;
}

async function getDocument(
  env,
  collection,
  id
) {

  if (!id) return null;

  try {

    const data =
      await firestoreRequest(
        env,
        "GET",
        encodeURIComponent(
          collection
        ) +
        "/" +
        encodeURIComponent(id)
      );

    return firestoreDocumentToObject(
      data
    );
  }

  catch (error) {

    const message =
      String(
        error.message || ""
      ).toLowerCase();

    if (
      message.includes(
        "not found"
      ) ||
      message.includes(
        "not_found"
      )
    ) {
      return null;
    }

    throw error;
  }
}

async function setDocument(
  env,
  collection,
  id,
  data
) {

  return firestoreRequest(
    env,
    "PATCH",
    encodeURIComponent(
      collection
    ) +
    "/" +
    encodeURIComponent(id),
    {
      fields:
        firestoreFields(data)
    }
  );
}

async function updateDocument(
  env,
  collection,
  id,
  data
) {

  const keys =
    Object.keys(data || {});

  if (!keys.length) {
    return getDocument(
      env,
      collection,
      id
    );
  }

  const mask =
    keys
      .map(
        key =>
          "updateMask.fieldPaths=" +
          encodeURIComponent(key)
      )
      .join("&");

  await firestoreRequest(
    env,
    "PATCH",
    encodeURIComponent(
      collection
    ) +
    "/" +
    encodeURIComponent(id) +
    "?" +
    mask,
    {
      fields:
        firestoreFields(data)
    }
  );

  return getDocument(
    env,
    collection,
    id
  );
}



// Targeted Firestore reads: fetch only documents matching one indexed field.
// A single equality filter avoids requiring a composite index and is much cheaper
// than paging through an entire collection for one class/student.
async function firestoreQueryByField(env, collection, field, value) {
  if (value === undefined || value === null || String(value) === "") return [];
  const projectId = envValue(env, "FIREBASE_PROJECT_ID", PROJECT_ID);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:runQuery`;
  const token = await googleAccessToken(env);
  const body = {
    structuredQuery: {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: firestoreValue(value) } }
    }
  };
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body)
  });
  const raw = await response.text();
  if (!response.ok) {
    let error = {}; try { error = JSON.parse(raw); } catch {}
    throw new Error(error?.error?.message || `Firestore query failed (${response.status}).`);
  }
  let items = [];
  try {
    const parsed = JSON.parse(raw);
    items = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    items = raw.split(/\r?\n/).filter(Boolean).map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  }
  return items.filter(item => item?.document?.name).map(item => firestoreDocumentToObject(item.document));
}

async function listDocumentsByClass(env, collection, className) {
  const name = canonicalClassName(className).trim();
  if (!name) return [];
  const [byClassName, byClass] = await Promise.all([
    firestoreQueryByField(env, collection, "className", name),
    firestoreQueryByField(env, collection, "class", name)
  ]);
  const merged = new Map();
  for (const item of [...byClassName, ...byClass]) merged.set(String(item.id || item.documentId || ""), item);
  return [...merged.values()].filter(item =>
    canonicalClassName(item.className || item.class).trim().toLowerCase() === name.toLowerCase()
  );
}

async function firestoreBatchGet(env, collection, ids) {
  const unique = [...new Set((ids || []).filter(Boolean).map(String))];
  const found = new Map();
  if (!unique.length) return found;
  const projectId = envValue(env, "FIREBASE_PROJECT_ID", PROJECT_ID);
  const base = `projects/${projectId}/databases/(default)/documents/${collection}/`;
  const token = await googleAccessToken(env);
  // Firestore batchGet accepts up to 100 documents per request.
  for (let i = 0; i < unique.length; i += 100) {
    const documents = unique.slice(i, i + 100).map(id => base + id);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:batchGet`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ documents })
    });
    const raw = await response.text();
    if (!response.ok) {
      let error = {};
      try { error = JSON.parse(raw); } catch {}
      throw new Error(error?.error?.message || `Firestore batch read failed (${response.status}).`);
    }
    // batchGet is a streaming JSON response; parse each JSON object line.
    for (const line of raw.split(/\r?\n/).filter(Boolean)) {
      let item;
      try { item = JSON.parse(line); } catch { continue; }
      if (item.found?.name) {
        const id = item.found.name.split("/").pop();
        found.set(id, firestoreDocumentToObject(item.found));
      }
    }
  }
  return found;
}

async function firestoreBatchSet(env, collection, documents) {
  if (!documents.length) return;
  const projectId = envValue(env, "FIREBASE_PROJECT_ID", PROJECT_ID);
  const url =
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(projectId) +
    "/databases/(default)/documents:commit";
  const token = await googleAccessToken(env);
  const writes = documents.map(doc => ({
    update: {
      name:
        "projects/" + projectId +
        "/databases/(default)/documents/" +
        collection + "/" + doc.id,
      fields: firestoreFields(doc.data)
    }
  }));
  const result = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token
    },
    body: JSON.stringify({ writes })
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) {
    throw new Error(data?.error?.message || "Firestore bulk write failed.");
  }
  const failed = (data.writeResults || []).filter(x => x.status?.code);
  if (failed.length) {
    throw new Error(`Firestore bulk write reported ${failed.length} failed record(s).`);
  }
}

async function deleteDocument(
  env,
  collection,
  id
) {

  try {

    await firestoreRequest(
      env,
      "DELETE",
      encodeURIComponent(
        collection
      ) +
      "/" +
      encodeURIComponent(id)
    );

  }

  catch (error) {

    const message =
      String(
        error.message || ""
      ).toLowerCase();

    if (
      !message.includes(
        "not found"
      ) &&
      !message.includes(
        "not_found"
      )
    ) {
      throw error;
    }
  }
}


/* ============================================================
   FIREBASE AUTH ADMIN
============================================================ */

async function firebaseAdmin(
  env,
  path,
  body
) {

  const token =
    await googleAccessToken(env);

  const project =
    envValue(
      env,
      "FIREBASE_PROJECT_ID",
      PROJECT_ID
    );

  const result =
    await fetch(
      "https://identitytoolkit.googleapis.com/v1/projects/" +
      encodeURIComponent(project) +
      "/" +
      path,
      {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " + token,
          "Content-Type":
            "application/json"
        },
        body:
          JSON.stringify(body)
      }
    );

  const data =
    await result
      .json()
      .catch(() => ({}));

  if (!result.ok) {

    throw new Error(
      data?.error?.message ||
      data?.error?.status ||
      "Firebase Authentication administration failed."
    );
  }

  return data;
}

async function resetAuthPassword(
  env,
  uid,
  password
) {

  return firebaseAdmin(
    env,
    "accounts:update",
    {
      localId: uid,
      password,
      returnSecureToken: false
    }
  );
}

async function deleteAuthUsers(
  env,
  uids
) {

  const unique =
    [
      ...new Set(
        uids.filter(Boolean)
      )
    ];

  for (
    let i = 0;
    i < unique.length;
    i += 1000
  ) {

    await firebaseAdmin(
      env,
      "accounts:batchDelete",
      {
        localIds:
          unique.slice(
            i,
            i + 1000
          ),
        force: true
      }
    );
  }
}


/* ============================================================
   CONTROL001 AUTHENTICATION
============================================================ */


function staffIdentityCandidates(profile = {}, firebaseUser = {}) {
  return [
    profile.loginCode,
    profile.staffCode,
    profile.staffId,
    profile.id,
    profile.code,
    firebaseUser.email ? String(firebaseUser.email).split("@")[0] : ""
  ]
    .filter(Boolean)
    .map(value => String(value).trim().toUpperCase());
}

function canonicalStaffId(profile = {}, firebaseUser = {}) {
  return staffIdentityCandidates(profile, firebaseUser)[0] || "";
}

function isControlStaffId(value) {
  return String(value || "").trim().toUpperCase() === "CONTROL001";
}

function isValidStaffId(value) {
  const code = String(value || "").trim().toUpperCase();
  return /^PRI(?:00[1-9]|0[1-4][0-9]|050)$/.test(code) ||
         /^COL(?:00[1-9]|0[1-4][0-9]|050)$/.test(code);
}

function assertStaffIdRole(school, loginCode, role) {
  const normalizedSchool = normalizeSchool(school);
  const code = String(loginCode || "").trim().toUpperCase();
  const normalizedRole = normalizeRole(role);

  if (!isValidStaffId(code)) {
    throw new Error("Staff IDs must be PRI001–PRI050 or COL001–COL050.");
  }

  if (normalizedSchool === "primary" && !code.startsWith("PRI")) {
    throw new Error("Nursery & Primary staff must use PRI001–PRI050.");
  }

  if (normalizedSchool === "college" && !code.startsWith("COL")) {
    throw new Error("College staff must use COL001–COL050.");
  }

}

function isControlActor(actor) {
  return normalizeRole(actor?.role) === "control" &&
    isControlStaffId(actor?.staffId || actor?.loginCode || actor?.staffCode || actor?.id);
}

async function verifyStaffAccess(
  env,
  idToken
) {
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: "Staff access requires a Firebase login."
    };
  }

  const result =
    await firebaseRequest(
      env,
      "accounts:lookup",
      { idToken }
    );

  if (!result.ok) {
    return {
      ok: false,
      status: 401,
      error: "Your Firebase session is invalid or expired."
    };
  }

  const data =
    await result.json().catch(() => ({}));

  const user = data.users?.[0];

  if (!user?.localId) {
    return {
      ok: false,
      status: 401,
      error: "Firebase user not found."
    };
  }

  const profile =
    await getDocument(
      env,
      "staff",
      user.localId
    );

  if (!profile) {
    return {
      ok: false,
      status: 403,
      error: "Authorized staff profile not found."
    };
  }

  if (profile.active !== true) {
    return {
      ok: false,
      status: 403,
      error: "This staff account is inactive."
    };
  }

  const role = normalizeRole(profile.role);

  if (
    ![
      "control",
      "teacher",
      "class_teacher",
      "other"
    ].includes(role)
  ) {
    return {
      ok: false,
      status: 403,
      error: "This staff account is not authorized."
    };
  }

  const identities = staffIdentityCandidates(profile, user);
  const staffId = identities[0] || "";

  return {
    ok: true,
    uid: user.localId,
    profile,
    staffId,
    identities
  };
}

/* ============================================================
   CONTROL-ONLY AUTHENTICATION
   Used by /staff-admin.
============================================================ */

async function verifyControl(
  env,
  idToken
) {
  const access = await verifyStaffAccess(env, idToken);

  if (!access.ok) {
    return access;
  }

  const role = normalizeRole(access.profile?.role);
  const identity = access.identities || staffIdentityCandidates(access.profile, {
    email: access.profile?.email || ""
  });

  if (role !== "control") {
    return {
      ok: false,
      status: 403,
      error: "Control access is restricted to CONTROL001."
    };
  }

  if (!identity.includes("CONTROL001")) {
    return {
      ok: false,
      status: 403,
      error: "Control access is reserved for CONTROL001."
    };
  }

  return {
    ...access,
    staffId: "CONTROL001"
  };
}

async function verifyDashboardAccess(
  env,
  idToken
) {
  const access = await verifyStaffAccess(env, idToken);
  if (!access.ok) return access;

  const role = normalizeRole(access.profile?.role);
  const staffId = access.staffId || canonicalStaffId(access.profile);

  if (role === "control") {
    if (!isControlStaffId(staffId) && !(access.identities || []).includes("CONTROL001")) {
      return {
        ok: false,
        status: 403,
        error: "Control access is reserved for CONTROL001."
      };
    }
    return { ...access, staffId: "CONTROL001" };
  }

  return { ...access, staffId };
}

function dashboardActionNames(value) {
  return String(value || "").trim().toLowerCase();
}

function assertDashboardActionAccess(action, actor) {
  const role = normalizeRole(actor?.role);
  const control = role === "control";
  const staff = role === "teacher" || role === "class_teacher" || role === "other";

  if (!control && !staff) {
    throw new Error("This staff account is not authorized for the dashboard.");
  }

  if (control) return;

  const a = dashboardActionNames(action);

  const controlOnly = new Set([
    "list_audit",
    "reset_college_staff_setup",
    "reset_staff_setup",
    "reset_setup",
    "staff_setup_reset",
    "save_public_staff",
    "delete_public_staff",
    "save_class_subject_register",
    "manage_class_subjects"
  ]);

  if (controlOnly.has(a)) {
    throw new Error("This action is restricted to CONTROL001.");
  }

  const regularStaffAllowed = new Set([
    "dashboard_summary",
    "list",
    "list_staff",
    "get_staff",
    "list_classes",
    "get_classes",
    "classes",
    "list_subjects",
    "get_subjects",
    "subjects",
    "list_students",
    "get_students",
    "students",
    "get_student",
    "create_student",
    "update_student",
    "get_student_id_card",
    "list_student_attendance",
    "get_student_attendance",
    "record_student_scan",
    "scan_student_id",
    "save_subject_results",
    "save_result_entries",
    "get_subject_result_entries",
    "get_class_teacher_result_review",
    "finalize_class_result",
    "get_class_subject_register",
    "save_class_result_settings",
    "save_student_result_assessment"
  ]);

  if (!regularStaffAllowed.has(a)) {
    throw new Error("This action is not available to regular staff.");
  }
}



/* ============================================================
   STAFF
============================================================ */

function normalizeStaff(input) {

  const school =
    normalizeSchool(
      input.school
    );

  const loginCode =
    String(
      input.loginCode ||
      input.staffCode ||
      ""
    )
      .trim()
      .toUpperCase();

  const name =
    String(
      input.name || ""
    ).trim();

  const role =
    normalizeRole(
      input.role
    );

  const password =
    String(
      input.password || ""
    ).trim() ||
    generatePassword();

  const homeroom =
    String(
      input.homeroom ||
      input.classTeacherOf ||
      ""
    ).trim();

  const otherClasses =
    cleanArray(
      input.otherTeachingClasses ||
      input.otherClasses
    );

  let assignedClasses =
    cleanArray(
      input.assignedClasses
    );

  let assignedSubjects =
    cleanArray(
      input.assignedSubjects
    );

  if (!school) {
    throw new Error(
      "School section is required."
    );
  }

  if (
    !/^[A-Z0-9]{4,30}$/.test(
      loginCode
    )
  ) {
    throw new Error(
      "Invalid staff ID."
    );
  }

  if (
    !loginCode.startsWith(
      schoolPrefix(school)
    )
  ) {

    throw new Error(
      `Staff ID ${loginCode} does not belong to the selected school.`
    );
  }

  if (!name) {
    throw new Error(
      "Staff name is required."
    );
  }

  if (
    ![
      "teacher",
      "class_teacher",
      "other"
    ].includes(role)
  ) {

    throw new Error(
      "Invalid staff role."
    );
  }

  if (password.length < 6) {
    throw new Error(
      "Password must be at least 6 characters."
    );
  }

  if (
    role === "teacher" ||
    role === "class_teacher"
  ) {

    assignedClasses =
      cleanArray([
        ...(homeroom
          ? [homeroom]
          : []),
        ...assignedClasses,
        ...otherClasses
      ]);

    if (!assignedClasses.length) {
      throw new Error(
        "Teaching staff must have at least one class."
      );
    }

    if (role === "teacher" && !assignedSubjects.length) {
      throw new Error(
        "Subject Teachers must have at least one assigned subject."
      );
    }

    if (
      role === "class_teacher" &&
      !homeroom
    ) {

      throw new Error(
        "Class Teacher must have a Class Teacher Of assignment."
      );
    }

  } else {

    assignedClasses = [];
    assignedSubjects = [];
  }

  return {
    school,
    loginCode,
    name,
    role,
    password,
    homeroom,
    assignedClasses,
    assignedSubjects
  };
}


function generateSecretAccessCode() {
  return randomCode(6);
}

async function createUniqueStaffSecret(env) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const secret = generateSecretAccessCode();
    const existing = await listDocuments(env, "staffSecrets");
    if (!existing.some(item => String(item.secretAccessCode || "").toUpperCase() === secret)) {
      return secret;
    }
  }
  throw new Error("Unable to generate a unique staff secret access code.");
}

async function getOrCreateStaffSecret(env, staff) {
  const uid = String(staff?.uid || staff?.id || "").trim();
  if (!uid) throw new Error("Staff UID is required.");

  const existing = await getDocument(env, "staffSecrets", uid);
  if (existing?.secretAccessCode) {
    return existing;
  }

  const now = new Date().toISOString();
  const secretAccessCode = await createUniqueStaffSecret(env);
  const record = {
    uid,
    staffId: staff.loginCode || staff.staffCode || "",
    secretAccessCode,
    active: staff.active !== false,
    createdAt: now,
    updatedAt: now
  };

  await setDocument(env, "staffSecrets", uid, record);
  return record;
}

async function listStaff(
  env,
  school = "",
  includeSecrets = false
) {

  const requestedSchool =
    normalizeSchool(school);

  const staff =
    await listDocuments(
      env,
      "staff"
    );

  const rows = staff
    .filter(item => {

      if (!requestedSchool) {
        return true;
      }

      return (
        normalizeSchool(
          item.school
        ) === requestedSchool
      );
    })
    .map(item => ({
      uid:
        item.uid ||
        item.id,

      id:
        item.id,

      loginCode:
        item.loginCode ||
        item.staffCode ||
        "",

      staffCode:
        item.staffCode ||
        item.loginCode ||
        "",

      name:
        item.name || "",

      role:
        normalizeRole(
          item.role || ""
        ),

      school:
        normalizeSchool(
          item.school
        ),

      active:
        item.active !== false,

      email:
        item.email || "",

      homeroom:
        item.homeroom ||
        item.classTeacherOf ||
        "",

      assignedClasses:
        cleanArray(
          item.assignedClasses
        ),

      assignedSubjects:
        cleanArray(
          item.assignedSubjects
        ),

      createdAt:
        item.createdAt || "",

      updatedAt:
        item.updatedAt || ""
    }));

  if (!includeSecrets) {
    return rows;
  }

  return Promise.all(
    rows.map(async item => {
      const secret = await getOrCreateStaffSecret(env, item);
      return {
        ...item,
        secretAccessCode: secret.secretAccessCode
      };
    })
  );
}

async function createFirebaseUser(
  env,
  loginCode,
  password
) {

  const result =
    await firebaseRequest(
      env,
      "accounts:signUp",
      {
        email:
          internalEmail(
            loginCode
          ),
        password,
        returnSecureToken: true
      }
    );

  if (!result.ok) {

    const data =
      await result
        .json()
        .catch(() => ({}));

    const code =
      data?.error?.message ||
      "FIREBASE_CREATE_FAILED";

    if (
      code === "EMAIL_EXISTS"
    ) {

      throw new Error(
        "Staff ID already exists in Firebase Authentication."
      );
    }

    throw new Error(code);
  }

  return result.json();
}

async function createStaff(
  env,
  input
) {

  const requestedSecret =
    String(
      input?.secretAccessCode ||
      input?.password ||
      ""
    ).trim().toUpperCase();

  const secretAccessCode =
    requestedSecret ||
    await createUniqueStaffSecret(env);

  const staff =
    normalizeStaff({
      ...input,
      password: secretAccessCode
    });

  assertStaffIdRole(
    staff.school,
    staff.loginCode,
    staff.role
  );

  const existing =
    await listStaff(
      env,
      staff.school
    );

  if (
    existing.some(
      item =>
        String(
          item.loginCode || ""
        ).toUpperCase() ===
        staff.loginCode
    )
  ) {

    throw new Error(
      `Staff ID ${staff.loginCode} already exists.`
    );
  }

  const auth =
    await createFirebaseUser(
      env,
      staff.loginCode,
      staff.password
    );

  const uid =
    auth.localId;

  if (!uid) {
    throw new Error(
      "Firebase did not return a staff UID."
    );
  }

  const now =
    new Date().toISOString();

  const profile = {

    uid,

    name:
      staff.name,

    loginCode:
      staff.loginCode,

    staffCode:
      staff.loginCode,

    role:
      staff.role,

    school:
      staff.school,

    homeroom:
      staff.homeroom,

    active:
      true,

    email:
      internalEmail(
        staff.loginCode
      ),

    assignedClasses:
      staff.assignedClasses,

    assignedSubjects:
      staff.assignedSubjects,

    createdAt:
      now,

    updatedAt:
      now
  };

  try {

    await setDocument(
      env,
      "staff",
      uid,
      profile
    );

  } catch (error) {

    try {
      await deleteAuthUsers(
        env,
        [uid]
      );
    }

    catch {}

    throw new Error(
      "Firebase account was created but the staff profile could not be saved: " +
      error.message
    );
  }

  try {
    await setDocument(
      env,
      "staffSecrets",
      uid,
      {
        uid,
        staffId: staff.loginCode,
        secretAccessCode,
        active: true,
        createdAt: now,
        updatedAt: now
      }
    );
  } catch (error) {
    try {
      await deleteDocument(env, "staff", uid);
    } catch {}
    try {
      await deleteAuthUsers(env, [uid]);
    } catch {}
    throw new Error(
      "Staff account was created but its secret access code could not be saved: " +
      error.message
    );
  }

  return {
    ...profile,
    secretAccessCode,
    password:
      secretAccessCode,
    temporaryPassword:
      secretAccessCode
  };
}


/* ============================================================
   STAFF GENERATOR
============================================================ */

async function generateStaff(
  env,
  input
) {

  const school =
    normalizeSchool(
      input.school
    );

  if (!school) {
    throw new Error(
      "Select Nursery & Primary or College first."
    );
  }

  const count =
    Math.min(
      50,
      Math.max(
        1,
        Number(
          input.count
        ) || 1
      )
    );

  const role =
    normalizeRole(
      input.role ||
      "teacher"
    );

  if (
    ![
      "teacher",
      "class_teacher",
      "other"
    ].includes(role)
  ) {

    throw new Error(
      "Invalid staff role."
    );
  }

  const prefix =
    schoolPrefix(
      school
    );

  const existing =
    new Set(
      (
        await listStaff(env)
      ).map(
        item =>
          String(
            item.loginCode || ""
          ).toUpperCase()
      )
    );

  const staff = [];

  const startNumber = 1;

  const endNumber = 50;

  const maxAvailable =
    endNumber - startNumber + 1;

  if (count > maxAvailable) {
    throw new Error(
      `Only ${maxAvailable} valid ${role} staff IDs are available for ${school}.`
    );
  }

  let number = startNumber;

  while (
    staff.length < count &&
    number <= endNumber
  ) {

    const code =
      prefix +
      String(number)
        .padStart(
          3,
          "0"
        );

    number++;

    if (
      existing.has(code)
    ) {
      continue;
    }

    staff.push({

      school,

      loginCode:
        code,

      password:
        generatePassword(),

      role,

      name: "",

      homeroom: "",

      assignedClasses: [],

      assignedSubjects: []
    });

    existing.add(code);
  }

  if (
    staff.length !== count
  ) {

    throw new Error(
      `Unable to generate ${count} unused staff IDs for ${school}.`
    );
  }

  return {
    school,
    prefix,
    role,
    count:
      staff.length,
    staff
  };
}

async function bulkCreate(
  env,
  items
) {

  if (
    !Array.isArray(items) ||
    !items.length
  ) {

    throw new Error(
      "Provide at least one staff record."
    );
  }

  if (
    items.length > 50
  ) {

    throw new Error(
      "Maximum 50 staff records per batch."
    );
  }

  const created = [];
  const failed = [];

  for (
    const item of items
  ) {

    try {

      created.push(
        await createStaff(
          env,
          item
        )
      );

    }

    catch (error) {

      failed.push({

        loginCode:
          item?.loginCode ||
          item?.staffCode ||
          "",

        name:
          item?.name || "",

        error:
          error?.message ||
          "Unable to create staff."
      });
    }
  }

  return {
    created,
    failed,

    summary: {
      requested:
        items.length,

      created:
        created.length,

      failed:
        failed.length
    }
  };
}


/* ============================================================
   STAFF ACTIONS
============================================================ */

async function setStaffActive(
  env,
  uid,
  active
) {

  const staff =
    await getDocument(
      env,
      "staff",
      uid
    );

  if (!staff) {
    throw new Error(
      "Staff member not found."
    );
  }

  if (
    normalizeRole(
      staff.role
    ) === "control"
  ) {

    throw new Error(
      "The Control account cannot be changed here."
    );
  }

  const updated = await updateDocument(
    env,
    "staff",
    uid,
    {
      active:
        Boolean(active),

      updatedAt:
        new Date().toISOString()
    }
  );

  const secret = await getDocument(env, "staffSecrets", uid);
  if (secret) {
    await updateDocument(env, "staffSecrets", uid, {
      active: Boolean(active),
      updatedAt: new Date().toISOString()
    });
  }

  return updated;
}

async function resetStaffPassword(
  env,
  uid
) {

  const staff =
    await getDocument(
      env,
      "staff",
      uid
    );

  if (!staff) {
    throw new Error(
      "Staff member not found."
    );
  }

  if (
    normalizeRole(
      staff.role
    ) === "control"
  ) {

    throw new Error(
      "The Control account cannot be reset from this tool."
    );
  }

  const secretAccessCode =
    await createUniqueStaffSecret(env);

  await resetAuthPassword(
    env,
    uid,
    secretAccessCode
  );

  await updateDocument(
    env,
    "staff",
    uid,
    {
      passwordUpdatedAt:
        new Date().toISOString(),

      updatedAt:
        new Date().toISOString()
    }
  );

  await setDocument(
    env,
    "staffSecrets",
    uid,
    {
      uid,
      staffId:
        staff.loginCode ||
        staff.staffCode ||
        "",
      secretAccessCode,
      active: staff.active !== false,
      updatedAt: new Date().toISOString()
    }
  );

  return {

    uid,

    loginCode:
      staff.loginCode ||
      staff.staffCode ||
      "",

    staffCode:
      staff.staffCode ||
      staff.loginCode ||
      "",

    name:
      staff.name || "",

    secretAccessCode,
    password:
      secretAccessCode,
    temporaryPassword:
      secretAccessCode
  };
}


async function updateStaffProfile(env, uid, input) {
  const id=String(uid||"").trim();
  if(!id) throw new Error("Staff UID is required.");
  const staff=await getDocument(env,"staff",id);
  if(!staff) throw new Error("Staff member not found.");
  const data={};
  if(input.name!==undefined){
    const name=String(input.name||"").trim();
    if(!name) throw new Error("Staff name is required.");
    data.name=name;
  }
  if(input.assignedSubjects!==undefined){
    data.assignedSubjects=cleanArray(input.assignedSubjects);
  }
  if(input.position!==undefined) data.position=String(input.position||"").trim();
  if(input.photoUrl!==undefined) data.photoUrl=String(input.photoUrl||"").trim();
  if(input.cmsCategory!==undefined){
    const c=String(input.cmsCategory||"").trim().toLowerCase();
    if(!["management","college","primary","non_teaching"].includes(c)) throw new Error("Invalid staff content category.");
    data.cmsCategory=c;
  }
  data.updatedAt=new Date().toISOString();
  return updateDocument(env,"staff",id,data);
}

async function updateAssignments(
  env,
  uid,
  input
) {

  const staff =
    await getDocument(
      env,
      "staff",
      uid
    );

  if (!staff) {
    throw new Error(
      "Staff member not found."
    );
  }

  const role =
    normalizeRole(
      staff.role
    );

  if (
    role !== "teacher" &&
    role !== "class_teacher"
  ) {

    throw new Error(
      "Assignments can only be applied to teaching staff."
    );
  }

  const homeroom =
    String(
      input.homeroom ||
      input.classTeacherOf ||
      ""
    ).trim();

  const assignedClasses =
    cleanArray([
      ...(homeroom
        ? [homeroom]
        : []),

      ...(input.assignedClasses || []),

      ...(input.otherTeachingClasses || [])
    ]);

  const assignedSubjects =
    cleanArray(
      input.assignedSubjects
    );

  if (
    !assignedClasses.length
  ) {

    throw new Error(
      "Teaching staff must have at least one class."
    );
  }

  if (
    role === "teacher" &&
    !assignedSubjects.length
  ) {
    throw new Error(
      "Subject Teachers must have at least one assigned subject."
    );
  }

  if (
    role === "class_teacher" &&
    !homeroom
  ) {

    throw new Error(
      "Class Teacher must have a Class Teacher Of assignment."
    );
  }

  return updateDocument(
    env,
    "staff",
    uid,
    {

      homeroom,

      assignedClasses,

      assignedSubjects,

      updatedAt:
        new Date().toISOString()
    }
  );
}


/* ============================================================
   STAFF HISTORY + AUDIT
============================================================ */

async function logStaffHistory(
  env,
  action,
  actor,
  staff,
  details = {}
) {

  const id =
    Date.now() +
    "-" +
    randomCode(8);

  await setDocument(
    env,
    "staffHistory",
    id,
    {

      action:
        String(action || ""),

      actorUid:
        String(
          actor?.uid ||
          actor?.id ||
          ""
        ),

      actorCode:
        String(
          actor?.loginCode ||
          actor?.staffCode ||
          ""
        ),

      actorName:
        String(
          actor?.name || ""
        ),

      staffUid:
        String(
          staff?.uid ||
          staff?.id ||
          ""
        ),

      staffCode:
        String(
          staff?.loginCode ||
          staff?.staffCode ||
          ""
        ),

      staffName:
        String(
          staff?.name || ""
        ),

      role:
        String(
          staff?.role || ""
        ),

      details,

      at:
        new Date().toISOString(),

      createdAt:
        new Date().toISOString()
    }
  );
}

async function getStaffHistory(
  env,
  query = ""
) {

  const history =
    await listDocuments(
      env,
      "staffHistory"
    );

  const search =
    String(
      query || ""
    )
      .trim()
      .toLowerCase();

  return history
    .filter(item => {

      if (!search) {
        return true;
      }

      return [
        item.staffName,
        item.staffCode,
        item.action,
        item.actorName,
        item.actorCode,
        item.staffUid
      ]
        .join(" ")
        .toLowerCase()
        .includes(search);
    })
    .sort(
      (a, b) =>
        String(
          b.at ||
          b.createdAt ||
          ""
        ).localeCompare(
          String(
            a.at ||
            a.createdAt ||
            ""
          )
        )
    )
    .slice(0, 500);
}

async function logAudit(
  env,
  action,
  actor,
  recordType = "",
  recordId = "",
  details = {}
) {

  const id =
    Date.now() +
    "-" +
    randomCode(8);

  await setDocument(
    env,
    "auditLogs",
    id,
    {

      timestamp:
        new Date().toISOString(),

      actorUid:
        String(
          actor?.uid ||
          actor?.id ||
          ""
        ),

      actorCode:
        String(
          actor?.loginCode ||
          actor?.staffCode ||
          ""
        ),

      actorName:
        String(
          actor?.name || ""
        ),

      action:
        String(action || ""),

      recordType:
        String(recordType || ""),

      recordId:
        String(recordId || ""),

      details
    }
  );
}

async function listAudit(
  env,
  query = ""
) {

  const logs =
    await listDocuments(
      env,
      "auditLogs"
    );

  const q =
    String(
      query || ""
    )
      .trim()
      .toLowerCase();

  return logs
    .filter(item =>
      !q ||
      [
        item.actorCode,
        item.actorName,
        item.action,
        item.recordType,
        item.recordId
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
    .sort(
      (a, b) =>
        String(
          b.timestamp || ""
        ).localeCompare(
          String(
            a.timestamp || ""
          )
        )
    )
    .slice(0, 500);
}


/* ============================================================
   CLASSES
============================================================ */

const INITIAL_CLASSES = [
  ...[
    ["playground", "Playground"],
    ["kg", "KG"],
    ["nursery-1", "Nursery 1"],
    ["nursery-2", "Nursery 2"],
    ["nursery-3", "Nursery 3"],
    ["jg", "JG"],
    ["basic-1", "Basic 1"],
    ["basic-2", "Basic 2"],
    ["basic-3", "Basic 3"],
    ["basic-4", "Basic 4"],
    ["basic-5a", "Basic 5A"],
    ["basic-5b", "Basic 5B"]
  ].map(([id, name]) => ({
    id, name, section: "primary", school: "primary",
    useArms: false, useDepartments: false, departments: []
  })),

  {
    id: "jss-1",
    name: "JSS 1",
    section: "junior",
    school: "college",
    useArms: false,
    useDepartments: false,
    departments: []
  },

  {
    id: "jss-2",
    name: "JSS 2",
    section: "junior",
    school: "college",
    useArms: false,
    useDepartments: false,
    departments: []
  },

  {
    id: "jss-3",
    name: "JSS 3",
    section: "junior",
    school: "college",
    useArms: false,
    useDepartments: false,
    departments: []
  },

  {
    id: "ss-1",
    name: "SS 1",
    section: "senior",
    school: "college",
    useArms: false,
    useDepartments: true,
    departments: [
      "Science",
      "Science - Agricultural Science",
      "Science - Food and Nutrition",
      "Arts",
      "Commercial"
    ]
  },

  {
    id: "ss-2",
    name: "SS 2",
    section: "senior",
    school: "college",
    useArms: false,
    useDepartments: true,
    departments: [
      "Science",
      "Science - Agricultural Science",
      "Science - Food and Nutrition",
      "Arts",
      "Commercial"
    ]
  },

  {
    id: "ss-3",
    name: "SS 3",
    section: "senior",
    school: "college",
    useArms: false,
    useDepartments: true,
    departments: [
      "Science",
      "Science - Agricultural Science",
      "Science - Food and Nutrition",
      "Arts",
      "Commercial"
    ]
  }

];

const SUBJECT_CATALOGS = {
  primary: [
    "National Value Education", "Arabic", "Basic Science and Technology",
    "Cultural and Creative Art", "Diction", "English Language", "French",
    "Handwriting", "History and Geography", "ICT", "Islamic Religious Studies",
    "Mathematics", "Prevocational Studies", "Quran", "Yoruba", "Other"
  ],
  college: [
    "English Language", "Mathematics", "Basic Science", "Basic Technology",
    "Social Studies", "Civic Education", "ICT", "Agricultural Science",
    "Home Economics", "Physical & Health Education", "Islamic Religious Studies",
    "French", "Arabic", "Business Studies", "Cultural & Creative Arts",
    "Security Education", "Yoruba", "History", "Further Mathematics", "Biology",
    "Chemistry", "Physics", "Economics", "Government", "Literature in English",
    "Commerce", "Financial Accounting", "Geography", "Christian Religious Studies",
    "Computer Science", "Data Processing", "Accounting", "Marketing", "Diction",
    "Garment Making", "Foods & Nutrition", "Creative & Cultural Arts (CCA)",
    "Islamic Religious Studies (IRS)", "Other"
  ]
};

function subjectsForSchool(school) {
  const normalized = normalizeSchool(school);
  const names = SUBJECT_CATALOGS[normalized] || [];
  const prefix = normalized === "college" ? "COL-SUB-" : "PRI-SUB-";
  return names.map((name, index) => ({
    id: prefix + String(index + 1).padStart(3, "0"),
    name,
    active: true
  }));
}

const SUBJECTS = [
  ...subjectsForSchool("primary").map(x => x.name),
  ...subjectsForSchool("college").map(x => x.name)
];


async function saveClass(env, input = {}) {
  const data = input.class || input;
  const school = normalizeSchool(data.school);
  const name = String(data.name || "").trim();
  const section = String(data.section || "").trim();

  if (!school) throw new Error("School section is required.");
  if (!name) throw new Error("Class name is required.");

  const id =
    String(data.id || "").trim() ||
    slug(name) + "-" + school;

  const isSeniorResultClass = /^SS\s*[123]$/i.test(name);
  const standardSeniorDepartments = [
    "Science",
    "Science - Agricultural Science",
    "Science - Food and Nutrition",
    "Arts",
    "Commercial"
  ];
  const payload = {
    id,
    name,
    section,
    school,
    capacity: Math.max(1, Number(data.capacity) || 35),
    useArms: school === "primary" ? false : Boolean(data.useArms),
    useDepartments: school === "primary" ? false : (isSeniorResultClass || Boolean(data.useDepartments)),
    departments: isSeniorResultClass
      ? standardSeniorDepartments
      : (Array.isArray(data.departments)
          ? data.departments.map(x => String(x).trim()).filter(Boolean)
          : (school === "college" && data.useDepartments ? standardSeniorDepartments : [])),
    active: data.active !== false,
    updatedAt: new Date().toISOString()
  };

  await setDocument(env, "classes", id, payload);
  return payload;
}

async function listClasses(env, school = "") {
  const requested = normalizeSchool(school);
  let stored = await listDocuments(env, "classes");

  if (!stored.length) {
    for (const cls of INITIAL_CLASSES) {
      await setDocument(env, "classes", cls.id, {
        ...cls,
        capacity: 35,
        active: true,
        updatedAt: new Date().toISOString()
      });
    }
    stored = await listDocuments(env, "classes");
  }

  const schoolOf = item => {
    const known = normalizeSchool(item.school);
    if (known) return known;
    return /^(JSS|SS)/i.test(String(item.name || item.className || "")) ? "college" : "primary";
  };
  const keyOf = (item, fallbackSchool = "") => {
    const name = canonicalClassName(item.name || item.className || "").trim().toLowerCase();
    return `${schoolOf(item) || fallbackSchool}|${name}`;
  };

  const storedByKey = new Map();
  for (const item of stored) {
    const key = keyOf(item);
    if (key.endsWith("|")) continue;
    storedByKey.set(key, item);
  }

  // Return the standard class catalogue even when the database also contains
  // custom classes. An explicitly inactive standard class remains hidden.
  const merged = [];
  const standardKeys = new Set();
  for (const cls of INITIAL_CLASSES) {
    const key = `${normalizeSchool(cls.school)}|${canonicalClassName(cls.name).trim().toLowerCase()}`;
    standardKeys.add(key);
    const existing = storedByKey.get(key);
    if (existing?.active === false) continue;
    const mergedClass = existing ? { ...cls, ...existing } : {
      ...cls,
      capacity: 35,
      active: true
    };
    if (normalizeSchool(mergedClass.school) === "primary") {
      mergedClass.useArms = false;
      mergedClass.useDepartments = false;
      mergedClass.departments = [];
    }
    if (/^SS\s*[123]$/i.test(mergedClass.name || "") && normalizeSchool(mergedClass.school) === "college") {
      mergedClass.section = "senior";
      mergedClass.useDepartments = true;
      mergedClass.departments = [
        "Science",
        "Science - Agricultural Science",
        "Science - Food and Nutrition",
        "Arts",
        "Commercial"
      ];
    }
    merged.push(mergedClass);
  }

  // Preserve every active custom class instead of filtering it against a fixed list.
  for (const item of stored) {
    const key = keyOf(item);
    if (standardKeys.has(key) || item.active === false) continue;
    const itemSchool = schoolOf(item);
    if (!itemSchool) continue;
    merged.push({
      ...item,
      school: itemSchool,
      name: String(item.name || item.className || "").trim()
    });
  }

  return merged
    .filter(item => !requested || normalizeSchool(item.school) === requested)
    .sort((a, b) => {
      const aStandard = standardKeys.has(keyOf(a));
      const bStandard = standardKeys.has(keyOf(b));
      if (aStandard && bStandard) return INITIAL_CLASSES.findIndex(x =>
        canonicalClassName(x.name).toLowerCase() === canonicalClassName(a.name).toLowerCase() &&
        normalizeSchool(x.school) === normalizeSchool(a.school)
      ) - INITIAL_CLASSES.findIndex(x =>
        canonicalClassName(x.name).toLowerCase() === canonicalClassName(b.name).toLowerCase() &&
        normalizeSchool(x.school) === normalizeSchool(b.school)
      );
      if (aStandard !== bStandard) return aStandard ? -1 : 1;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
}

function classPlacementOptions(
  classes
) {

  const result = [];

  for (
    const cls
    of classes
  ) {

    if (
      cls.section ===
        "primary" &&
      cls.useArms
    ) {

      result.push(
        cls.name + "A",
        cls.name + "B"
      );

    } else if (
      cls.section ===
        "senior" &&
      cls.useDepartments
    ) {

      for (
        const department
        of cleanArray(
          cls.departments
        )
      ) {

        result.push(
          cls.name +
          " — " +
          department
        );
      }

    } else {

      result.push(
        cls.name
      );
    }
  }

  return [
    ...new Set(result)
  ];
}


/* ============================================================
   STUDENTS
============================================================ */


function studentClassDefinition(className) {
  const name = canonicalClassName(className).toLowerCase();
  const primary = INITIAL_CLASSES.find(x => x.school === "primary" && canonicalClassName(x.name).toLowerCase() === name);
  const college = INITIAL_CLASSES.find(x => x.school === "college" && canonicalClassName(x.name).toLowerCase() === name);
  return primary || college || null;
}

function normalizeStudentPlacement(input) {
  const school = normalizeSchool(input.school);
  const rawClassName = String(input.className || input.class || "").trim();
  const className = canonicalClassName(rawClassName);
  const arm = String(input.arm || "").trim().toUpperCase();
  const department = String(input.department || "").trim();
  const def = input.classDefinition || studentClassDefinition(className);

  if (!def) throw new Error(`Invalid class: ${className || "missing"}.`);
  if (normalizeSchool(def.school) !== school) {
    throw new Error(`${className} does not belong to the selected school section.`);
  }

  if (school === "primary") {
    if (department) throw new Error("Department is not used in Nursery & Primary.");
    // Nursery & Primary classes are whole classes; no arm is assigned.
    // Keep the College validation below unchanged.
    return { className, arm: "", department: "" };
  }

  if (/^SS [123]$/i.test(className)) {
    if (![
      "Science", "Science - Agricultural Science", "Science - Food and Nutrition",
      "Arts", "Commercial"
    ].includes(department)) {
      throw new Error("SS1–SS3 students must have Science, Science - Agricultural Science, Science - Food and Nutrition, Arts or Commercial as their department.");
    }
    if (arm) throw new Error("College does not use arms.");
    return { className, arm: "", department };
  }

  if (arm || department) {
    throw new Error("JSS1–JSS3 does not use arms or departments.");
  }
  return { className, arm: "", department: "" };
}

async function nextStudentSlot(env, school, existing, reserved = new Set()) {
  const prefix = normalizeSchool(school) === "college" ? "COL-STU-" : "PRI-STU-";
  let max = 0;
  for (const item of existing || []) {
    const code = String(item.slotCode || item.studentSlot || "").toUpperCase();
    if (!code.startsWith(prefix)) continue;
    const n = Number(code.slice(prefix.length));
    if (Number.isFinite(n)) max = Math.max(max, n);
  }
  let n = max + 1;
  while (reserved.has(prefix + String(n).padStart(3, "0"))) n++;
  return prefix + String(n).padStart(3, "0");
}

async function normalizeStudentPlacementFromCatalogue(env, input, suppliedCatalogue = null) {
  const school = normalizeSchool(input.school);
  const className = canonicalClassName(input.className || input.class || "");
  const catalogue = suppliedCatalogue || await listClasses(env, school);
  const definition = catalogue.find(item =>
    normalizeSchool(item.school) === school &&
    canonicalClassName(item.name || item.className || "").trim().toLowerCase() ===
      className.trim().toLowerCase()
  );
  if (!definition) throw new Error(`Class "${className}" is not available in the active Class Directory.`);
  return normalizeStudentPlacement({ ...input, classDefinition: definition });
}

async function createStudent(
  env,
  input
) {

  const school =
    normalizeSchool(input.school);

  const studentName =
    String(
      input.studentName ||
      input.name ||
      ""
    ).trim();

  let slotCode =
    String(
      input.slotCode ||
      input.studentSlot ||
      ""
    ).trim().toUpperCase();

  const admissionNumber =
    String(
      input.admissionNumber ||
      ""
    ).trim();

  const className =
    String(
      input.className ||
      input.class ||
      ""
    ).trim();

  if (!school) {
    throw new Error("School section is required.");
  }

  if (!studentName) {
    throw new Error("Student name is required.");
  }

  if (!admissionNumber) {
    throw new Error("Admission number is required.");
  }

  if (!className) {
    throw new Error("Class is required.");
  }

  const placement = await normalizeStudentPlacementFromCatalogue(env, {
    school,
    className,
    arm: input.arm,
    department: input.department
  });

  const students = await listDocuments(env, "students");

  if (!slotCode) {
    slotCode = await nextStudentSlot(env, school, students);
  }

  if (!/^(PRI|COL)-STU-\d{3,6}$/i.test(slotCode)) {
    throw new Error("Invalid student slot.");
  }

  const expectedPrefix =
    school === "college" ? "COL-STU-" : "PRI-STU-";

  if (!slotCode.startsWith(expectedPrefix)) {
    throw new Error(
      `Student slot ${slotCode} does not belong to the selected school.`
    );
  }

  const existingSlot =
    students.find(
      item =>
        String(
          item.slotCode ||
          item.studentSlot ||
          ""
        ).trim().toUpperCase() === slotCode
    );

  if (existingSlot) {
    throw new Error(
      `Student slot ${slotCode} is already in use.`
    );
  }

  if (
    admissionNumber &&
    students.some(
      item =>
        String(item.admissionNumber || "")
          .trim()
          .toLowerCase() === admissionNumber.toLowerCase()
    )
  ) {
    throw new Error(
      `Admission number ${admissionNumber} already exists.`
    );
  }

  const id = studentId();
  const now = new Date().toISOString();

  const student = {

    studentId: id,

    slotCode,

    school,

    studentName,

    admissionNumber,

    className,

    class: className,

    classLevel:
      String(input.classLevel || "").trim(),

    section:
      String(
        input.section ||
        input.schoolSection ||
        ""
      ).trim().toLowerCase(),

    arm: placement.arm,

    department: placement.department,

    gender:
      String(input.gender || "").trim(),

    dateOfBirth:
      String(input.dateOfBirth || "").trim(),

    passportUrl:
      String(input.passportUrl || "").trim(),

    passportPath:
      String(input.passportPath || "").trim(),

    classTeacherUid:
      String(input.classTeacherUid || "").trim(),

    guardianName:
      String(input.guardianName || "").trim(),

    guardianPhone:
      String(input.guardianPhone || "").trim(),

    guardianWhatsApp:
      String(input.guardianWhatsApp || "").trim(),

    guardianEmail:
      String(input.guardianEmail || "").trim(),

    address:
      String(input.address || "").trim(),

    resultAccessCode:
      resultAccessCode(),

    scanCode:
      scanCode(),

    active: true,

    createdAt: now,
    updatedAt: now
  };

  await setDocument(
    env,
    "students",
    id,
    student
  );

  return student;
}

async function listStudents(
  env,
  query = "",
  school = "",
  className = ""
) {

  const requested =
    normalizeSchool(
      school
    );

  let sourceStudents;
  if (className) {
    sourceStudents = await listDocumentsByClass(env, "students", className);
  } else if (requested) {
    // Preserve legacy school labels while avoiding a whole-school database scan.
    const schoolLabels = requested === "primary"
      ? ["primary", "nursery", "nursery-primary"]
      : ["college", "secondary", "junior", "senior", "junior secondary", "senior secondary", "balad comprehensive college"];
    const groups = await Promise.all(schoolLabels.map(label => firestoreQueryByField(env, "students", "school", label)));
    const unique = new Map();
    for (const group of groups) for (const student of group) unique.set(student.id, student);
    sourceStudents = [...unique.values()];
  } else {
    sourceStudents = await listDocuments(env, "students");
  }

  const students = sourceStudents
      .filter(
        item =>
          !requested ||
          normalizeSchool(
            item.school
          ) === requested
      );

  const search =
    String(
      query || ""
    )
      .trim()
      .toLowerCase();

  const result =
    search
      ? students.filter(
          student =>
            [
              student.studentName,
              student.admissionNumber,
              student.className,
              student.classLevel,
              student.guardianName,
              student.guardianPhone
            ]
              .join(" ")
              .toLowerCase()
              .includes(search)
        )
      : students;

  result.sort(
    (a, b) =>
      String(
        a.studentName || ""
      ).localeCompare(
        String(
          b.studentName || ""
        )
      )
  );

  return result;
}

async function updateStudent(
  env,
  id,
  updates
) {

  const student =
    await getDocument(
      env,
      "students",
      id
    );

  if (!student) {
    throw new Error(
      "Student not found."
    );
  }

  const allowed = [

    "studentName",
    "admissionNumber",
    "className",
    "classLevel",
    "class",
    "arm",
    "department",
    "gender",
    "dateOfBirth",
    "passportUrl",
    "passportPath",
    "guardianName",
    "guardianPhone",
    "guardianWhatsApp",
    "guardianEmail",
    "address",
    "classTeacherUid"

  ];

  const data = {};

  for (
    const field
    of allowed
  ) {

    if (
      updates[field] !==
      undefined
    ) {

      data[field] =
        typeof updates[field] ===
        "string"
          ? updates[field].trim()
          : updates[field];
    }
  }

  const targetSchool = normalizeSchool(student.school);
  const targetPlacement = await normalizeStudentPlacementFromCatalogue(env, {
    school: targetSchool,
    className: updates.className !== undefined ? updates.className : (student.className || student.class),
    arm: updates.arm !== undefined ? updates.arm : student.arm,
    department: updates.department !== undefined ? updates.department : student.department
  });

  data.className = targetPlacement.className;
  data.class = targetPlacement.className;
  data.arm = targetPlacement.arm;
  data.department = targetPlacement.department;

  if (updates.className !== undefined) {
    data.classLevel = String(updates.classLevel !== undefined ? updates.classLevel : (student.classLevel || "")).trim();
  }

  data.updatedAt =
    new Date().toISOString();

  return updateDocument(
    env,
    "students",
    id,
    data
  );
}

async function saveStudentResultAssessment(env, actor, payload) {
  const role = normalizeRole(actor.role);
  if (!["control", "class_teacher"].includes(role)) {
    throw new Error("Only Control or the assigned Class Teacher can save student result assessments.");
  }
  const id = String(payload.studentId || payload.id || "").trim();
  if (!id) throw new Error("Student ID is required.");
  const student = await getDocument(env, "students", id);
  if (!student) throw new Error("Student not found.");
  if (role === "class_teacher" && !classTeacherOwnsStudent(actor, student)) {
    throw new Error("You can only update students in your assigned class.");
  }
  const updates = payload.assessment || {};
  const fields = ["teacherRemark", "affective", "psychomotor"];
  const data = {};
  for (const field of fields) {
    if (updates[field] !== undefined) {
      const value = updates[field];
      if (typeof value === "string" && value.length > 2000) throw new Error(`${field} is too long.`);
      data[field] = value;
    }
  }
  data.resultAssessmentUpdatedAt = new Date().toISOString();
  data.resultAssessmentUpdatedBy = actor.uid || actor.id || actor.loginCode || "";
  await updateDocument(env, "students", id, data);
  return { studentId: id, assessment: data, message: "Student remark and assessments saved." };
}

async function setStudentActive(
  env,
  id,
  active
) {

  const student =
    await getDocument(
      env,
      "students",
      id
    );

  if (!student) {
    throw new Error(
      "Student not found."
    );
  }

  return updateDocument(
    env,
    "students",
    id,
    {
      active:
        Boolean(active),

      updatedAt:
        new Date().toISOString()
    }
  );
}

async function resetStudentCode(
  env,
  id
) {

  const student =
    await getDocument(
      env,
      "students",
      id
    );

  if (!student) {
    throw new Error(
      "Student not found."
    );
  }

  return updateDocument(
    env,
    "students",
    id,
    {
      resultAccessCode:
        resultAccessCode(),

      updatedAt:
        new Date().toISOString()
    }
  );
}


async function bulkCreateStudents(env, input) {
  const school = normalizeSchool(input.school);
  if (!school) throw new Error("Select Nursery & Primary or College first.");
  const rows = Array.isArray(input.students) ? input.students : [];
  if (!rows.length) throw new Error("No student rows were provided.");
  if (rows.length > 500) throw new Error("Maximum 500 students per Excel import.");

  const existing = await listDocuments(env, "students");
  const classCatalogue = await listClasses(env, school);
  const existingAdmissions = new Set(
    existing.map(x => String(x.admissionNumber || "").trim().toLowerCase()).filter(Boolean)
  );
  const existingSlots = new Set(
    existing.map(x => String(x.slotCode || x.studentSlot || "").trim().toUpperCase()).filter(Boolean)
  );
  const batchAdmissions = new Set();
  const reservedSlots = new Set(existingSlots);
  const prepared = [];
  const failed = [];

  for (let i = 0; i < rows.length; i++) {
    const inputRow = rows[i] || {};
    try {
      const studentName = String(inputRow.studentName || inputRow.name || "").trim();
      const admissionNumber = String(inputRow.admissionNumber || "").trim();
      if (!studentName) throw new Error("Student name is required.");
      if (!admissionNumber) throw new Error("Admission number is required.");
      const placement = await normalizeStudentPlacementFromCatalogue(env, {
        school,
        className: inputRow.className || inputRow.class,
        arm: inputRow.arm,
        department: inputRow.department
      }, classCatalogue);
      const admissionKey = admissionNumber.toLowerCase();
      if (existingAdmissions.has(admissionKey) || batchAdmissions.has(admissionKey)) {
        throw new Error(`Admission number ${admissionNumber} already exists.`);
      }
      batchAdmissions.add(admissionKey);
      const slotCode = await nextStudentSlot(env, school, existing, reservedSlots);
      reservedSlots.add(slotCode);
      const id = studentId();
      const now = new Date().toISOString();
      prepared.push({
        id,
        data: {
          studentId: id,
          slotCode,
          school,
          studentName,
          admissionNumber,
          className: placement.className,
          class: placement.className,
          classLevel: String(inputRow.classLevel || "").trim(),
          section: String(inputRow.section || inputRow.schoolSection || "").trim().toLowerCase(),
          arm: placement.arm,
          department: placement.department,
          gender: String(inputRow.gender || "").trim(),
          dateOfBirth: String(inputRow.dateOfBirth || "").trim(),
          passportUrl: String(inputRow.passportUrl || "").trim(),
          passportPath: String(inputRow.passportPath || "").trim(),
          guardianName: String(inputRow.guardianName || "").trim(),
          guardianPhone: String(inputRow.guardianPhone || "").trim(),
          guardianWhatsApp: String(inputRow.guardianWhatsApp || "").trim(),
          guardianEmail: String(inputRow.guardianEmail || "").trim(),
          address: String(inputRow.address || "").trim(),
          resultAccessCode: resultAccessCode(),
          scanCode: scanCode(),
          active: true,
          createdAt: now,
          updatedAt: now
        }
      });
    } catch (error) {
      failed.push({
        row: i + 2,
        admissionNumber: String(inputRow.admissionNumber || ""),
        name: String(inputRow.studentName || inputRow.name || ""),
        error: error?.message || "Unable to prepare student."
      });
    }
  }

  for (let i = 0; i < prepared.length; i += 400) {
    await firestoreBatchSet(env, "students", prepared.slice(i, i + 400));
  }

  return {
    created: prepared.map(x => x.data),
    failed,
    summary: { requested: rows.length, created: prepared.length, failed: failed.length }
  };
}

async function deleteStudent(
  env,
  id
) {

  const student =
    await getDocument(
      env,
      "students",
      id
    );

  if (!student) {
    throw new Error(
      "Student not found."
    );
  }

  await deleteDocument(
    env,
    "students",
    id
  );

  return {
    deleted: id
  };
}



/* ============================================================
   RESULT SYSTEM
   ------------------------------------------------------------
   Primary      = A++ / A+ / A / B / C / D / F
   Junior       = A / B / C / D / E / F
   Senior       = A / B / C / D / E / F
   Psychomotor = A / B / C for Primary/Junior/Senior result
   ------------------------------------------------------------ */

function normalizeResultSection(value, school, className) {
  const raw = String(value || "").trim().toLowerCase();

  if (raw === "primary") return "primary";
  if (raw === "junior" || raw === "jss" || raw === "junior-secondary") return "junior";
  if (raw === "senior" || raw === "sss" || raw === "senior-secondary") return "senior";

  const cls = String(className || "").toUpperCase();

  if (/^(SS|SENIOR)/.test(cls)) return "senior";
  if (/^(JS|JSS|JUNIOR)/.test(cls)) return "junior";

  return normalizeSchool(school) === "primary"
    ? "primary"
    : "junior";
}

function resultGrade(total, section) {
  const n = Number(total || 0);

  if (section === "primary") {
    if (n >= 90) return "A++";
    if (n >= 80) return "A+";
    if (n >= 70) return "A";
    if (n >= 60) return "B";
    if (n >= 50) return "C";
    if (n >= 40) return "D";
    return "F";
  }

  if (section === "junior") {
    if (n >= 70) return "A";
    if (n >= 60) return "B";
    if (n >= 50) return "C";
    if (n >= 40) return "D";
    if (n >= 30) return "E";
    return "F";
  }

  if (n >= 75) return "A";
  if (n >= 65) return "B";
  if (n >= 55) return "C";
  if (n >= 45) return "D";
  if (n >= 40) return "E";
  return "F";
}

function resultRemark(grade) {
  switch (String(grade || "").toUpperCase()) {
    case "A++":
    case "A+":
    case "A":
      return "Excellent";
    case "B":
      return "Very Good";
    case "C":
      return "Good";
    case "D":
      return "Fair";
    case "E":
      return "Pass";
    default:
      return "Needs Improvement";
  }
}

function teacherAssignedClasses(actor) {
  return cleanArray([
    ...(actor?.assignedClasses || []),
    actor?.homeroom || actor?.classTeacherOf || ""
  ]).map(canonicalClassName);
}

function assertTeacherClassAccess(actor, className) {
  const role = normalizeRole(actor?.role);
  if (!["teacher", "class_teacher"].includes(role)) {
    throw new Error("Teacher access is required.");
  }

  const requested = canonicalClassName(className).trim().toLowerCase();
  if (!teacherAssignedClasses(actor).some(item => String(item).trim().toLowerCase() === requested)) {
    throw new Error(
      `You are not assigned to ${canonicalClassName(className)}.`
    );
  }
}

function assertTeacherSubjectAccess(actor, subject) {
  const role = normalizeRole(actor?.role);
  if (!["teacher", "class_teacher"].includes(role)) {
    throw new Error("Teacher access is required.");
  }

  // Class Teachers may enter any subject for a class they are
  // authorised to manage. Subject teachers remain limited to
  // their assigned subjects.
  if (role === "class_teacher") return;

  const assigned =
    cleanArray(actor.assignedSubjects);

  if (
    !assigned.some(
      item =>
        String(item).trim().toLowerCase() ===
        String(subject).trim().toLowerCase()
    )
  ) {
    throw new Error(
      `You are not assigned to ${subject}.`
    );
  }
}

async function saveSubjectResults(env, actor, payload) {
  const className = String(payload.className || "").trim();
  const subject = String(payload.subject || "").trim();
  const term = String(payload.term || "").trim();
  const session = String(payload.session || payload.academicSession || "").trim();
  const selectedDepartment = String(payload.department || "").trim();
  const school = normalizeSchool(payload.school || actor.school);
  const section = normalizeResultSection(payload.section, school, className);
  const isSenior = /^SS\s*[123]/i.test(className);

  if (!className || !subject || !term || !session || !school) {
    throw new Error("School, class, subject, term and academic session are required.");
  }
  if (subject.toLowerCase() === "other") {
    throw new Error("Enter the actual registered subject name instead of 'Other'.");
  }

  const isCustomSubject = Boolean(payload.customSubject) && subject.toLowerCase() !== "other";
  if (payload.customSubject) {
    if (!isCustomSubject) throw new Error("Enter the actual name of the missing subject.");
    if (subject.length > 120) throw new Error("Subject name is too long.");
  }

  const role = normalizeRole(actor.role);
  if (role !== "control") {
    assertTeacherClassAccess(actor, className);
    if (isCustomSubject && role !== "class_teacher") {
      throw new Error("Only the Class Teacher can add a new subject.");
    }
    if (!isCustomSubject) assertTeacherSubjectAccess(actor, subject);
  }

  const rows = Array.isArray(payload.results) ? payload.results : [];
  if (!rows.length) throw new Error("No result rows were supplied.");

  const classStudents = (await listStudents(env, "", school, className)).filter(student =>
    student.active !== false &&
    canonicalClassName(student.className || student.class).trim().toLowerCase() ===
      canonicalClassName(className).trim().toLowerCase()
  );

  // Senior College uses a separate register for each student's exact department.
  const registersByDepartment = new Map();
  if (isSenior) {
    const departments = [...new Set(classStudents.map(studentSubjectCombination).filter(Boolean))];
    await Promise.all(departments.map(async department => {
      registersByDepartment.set(
        department,
        await getClassSubjectRegister(env, school, className, department, term, session)
      );
    }));
  } else {
    registersByDepartment.set(
      "",
      await getClassSubjectRegister(env, school, className, "", term, session)
    );
  }

  const studentMap = new Map();
  for (const student of classStudents) {
    for (const key of resultStudentKeys(student)) studentMap.set(key, student);
  }

  const valid = [];
  const failed = [];
  const seenStudents = new Set();

  for (const row of rows) {
    const keys = [...new Set([
      row.studentId, row.id, row.uid, row.studentUid, row.documentId
    ].map(value => String(value || "").trim()).filter(Boolean))];
    const student = keys.map(key => studentMap.get(key)).find(Boolean);
    const submittedId = keys[0] || "";

    if (!student) {
      failed.push({ studentId: submittedId, error: "Student not found in the selected class." });
      continue;
    }

    const studentKeys = resultStudentKeys(student);
    const uniqueStudentKey = studentKeys[0] || submittedId;
    if (seenStudents.has(uniqueStudentKey)) {
      failed.push({ studentId: submittedId, error: "Duplicate student row was supplied." });
      continue;
    }
    seenStudents.add(uniqueStudentKey);

    if (canonicalClassName(student.className || student.class).trim().toLowerCase() !==
        canonicalClassName(className).trim().toLowerCase()) {
      failed.push({ studentId: submittedId, error: "Student is not in the selected class." });
      continue;
    }

    const studentDepartment = isSenior ? studentSubjectCombination(student) : "";
    if (isSenior && !studentDepartment) {
      failed.push({ studentId: submittedId, error: "Student department/subject combination is missing from the student record." });
      continue;
    }
    if (isSenior && selectedDepartment &&
        studentDepartment !== normalizeDepartment(selectedDepartment)) {
      failed.push({ studentId: submittedId, error: "Student is not in the selected department." });
      continue;
    }

    const register = registersByDepartment.get(studentDepartment);
    if (!register?.subjects?.length) {
      failed.push({
        studentId: submittedId,
        error: isSenior
          ? `No subject register is saved for this student's department (${studentDepartment}).`
          : "No subject register is saved for this class, term and session."
      });
      continue;
    }
    if (!register.subjects.some(item =>
      String(item).trim().toLowerCase() === subject.toLowerCase()
    )) {
      failed.push({ studentId: submittedId, error: "This subject is not registered for this student/class combination." });
      continue;
    }

    // Empty inputs are not scores. A teacher must deliberately enter 0 for a genuine zero.
    const rawCA = row.ca;
    const rawExam = row.exam;
    if (rawCA === null || rawCA === undefined || String(rawCA).trim() === "" ||
        rawExam === null || rawExam === undefined || String(rawExam).trim() === "") {
      failed.push({ studentId: submittedId, error: "Both CA and Exam scores are required. Enter 0 only when the student genuinely scored zero." });
      continue;
    }

    const ca = Number(rawCA);
    const exam = Number(rawExam);
    if (!Number.isFinite(ca) || !Number.isFinite(exam) || ca < 0 || ca > 40 || exam < 0 || exam > 60) {
      failed.push({ studentId: submittedId, error: "CA must be 0–40 and Exam must be 0–60." });
      continue;
    }

    const studentId = String(student.studentId || student.id || student.uid || submittedId).trim();
    const legacyId = `${studentId}_${section}_${term}_${subject}`.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 140);
    const resultId = `${studentId}_${section}_${normalizeResultTerm(term)}_${session}_${subject}`.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 140);
    valid.push({ row, student, studentId, studentDepartment, ca, exam, resultId, legacyId });
  }

  if (!valid.length) {
    return { saved: [], failed, savedCount: 0, failedCount: failed.length, message: "No valid result rows were saved." };
  }

  const resultLookupIds = [...new Set(valid.flatMap(item => [item.resultId, item.legacyId]))];
  const existingAndLegacyMap = await firestoreBatchGet(env, "studentResults", resultLookupIds);
  const now = new Date().toISOString();
  const records = [];

  for (const item of valid) {
    const { row, student, studentId, studentDepartment, ca, exam, resultId, legacyId } = item;
    const current = existingAndLegacyMap.get(resultId);
    const legacy = existingAndLegacyMap.get(legacyId);
    const useLegacy = !current && legacy &&
      (!legacy.session || String(legacy.session).toLowerCase() === session.toLowerCase());
    const existing = current || (useLegacy ? legacy : {}) || {};

    if (existing.status === "finalized" && role !== "control") {
      failed.push({ studentId, error: "This result has already been finalized. Ask Control to reopen it before making changes." });
      continue;
    }

    const finalResultId = useLegacy ? legacyId : resultId;
    const total = ca + exam;
    const grade = resultGrade(total, section);
    records.push({
      ...existing,
      resultId: finalResultId,
      studentId,
      studentDocId: String(student.id || student.documentId || existing.studentDocId || ""),
      studentDocumentId: String(student.id || student.documentId || existing.studentDocumentId || ""),
      studentUid: String(student.uid || student.studentUid || existing.studentUid || ""),
      school,
      section,
      className,
      department: studentDepartment || "",
      subject,
      term,
      session,
      ca,
      exam,
      total,
      grade,
      remark: resultRemark(grade),
      position: existing.position || row.position || "",
      firstTerm: existing.firstTerm ?? row.firstTerm ?? "",
      secondTerm: existing.secondTerm ?? row.secondTerm ?? "",
      cumulativeAverage: existing.cumulativeAverage ?? row.cumulativeAverage ?? "",
      status: "saved",
      createdAt: existing.createdAt || now,
      updatedAt: now
    });
  }

  for (let i = 0; i < records.length; i += 400) {
    await firestoreBatchSet(env, "studentResults", records.slice(i, i + 400).map(record => ({
      id: record.resultId,
      data: record
    })));
  }

  return {
    saved: records,
    failed,
    savedCount: records.length,
    failedCount: failed.length,
    message: failed.length ? "Some result rows were not saved. Review the failed rows before continuing." : "Results saved successfully."
  };
}

async function getSubjectResultEntries(env, actor, payload) {
  const className = String(payload.className || "").trim();
  const subject = String(payload.subject || "").trim();
  const term = String(payload.term || "").trim();
  const session = String(payload.session || payload.academicSession || "").trim();
  const school = normalizeSchool(payload.school || actor.school);
  if (!className || !subject || !term || !session || !school) {
    throw new Error("School, class, subject, term and academic session are required.");
  }

  const role = normalizeRole(actor.role);
  if (role !== "control") {
    assertTeacherClassAccess(actor, className);
    assertTeacherSubjectAccess(actor, subject);
  }

  const [students, results] = await Promise.all([
    listStudents(env, "", school, className),
    listDocumentsByClass(env, "studentResults", className)
  ]);
  const classKey = canonicalClassName(className).trim().toLowerCase();
  const saved = results.filter(result =>
    canonicalClassName(result.className || result.class).trim().toLowerCase() === classKey &&
    String(result.subject || "").trim().toLowerCase() === subject.toLowerCase() &&
    normalizeResultTerm(result.term) === normalizeResultTerm(term) &&
    String(result.session || "").trim().toLowerCase() === session.toLowerCase() &&
    (!normalizeSchool(result.school) || normalizeSchool(result.school) === school)
  );

  const byStudent = new Map();
  for (const result of saved) {
    for (const key of resultStudentKeys(result)) {
      const previous = byStudent.get(key);
      if (!previous || String(result.updatedAt || "") >= String(previous.updatedAt || "")) {
        byStudent.set(key, result);
      }
    }
  }

  const roster = students.filter(student =>
    student.active !== false &&
    canonicalClassName(student.className || student.class).trim().toLowerCase() === classKey
  );

  return {
    className,
    subject,
    term,
    session,
    results: roster.map(student => {
      const record = resultStudentKeys(student).map(key => byStudent.get(key)).find(Boolean) || null;
      return {
        studentId: String(student.studentId || student.id || student.uid || ""),
        studentDocId: String(student.id || student.documentId || ""),
        department: studentSubjectCombination(student),
        ca: record?.ca ?? "",
        exam: record?.exam ?? "",
        total: record?.total ?? "",
        grade: record?.grade ?? "",
        status: record?.status || "",
        updatedAt: record?.updatedAt || ""
      };
    })
  };
}

function resultStudentKeys(student) {
  return [...new Set([
    student?.studentId, student?.studentDocId, student?.id,
    student?.uid, student?.studentUid, student?.documentId
  ].map(x => String(x || "").trim()).filter(Boolean))];
}

function normalizeDepartment(value) {
  const department = String(value || "").trim().toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ");
  if (department.includes("agricultural")) return "science_agricultural_science";
  if (department.includes("food and nutrition") || department.includes("food & nutrition")) return "science_food_and_nutrition";
  if (department.startsWith("science")) return "science";
  if (department.startsWith("arts") || department.startsWith("art")) return "arts";
  if (department.startsWith("commercial") || department.startsWith("commerce")) return "commercial";
  return department;
}

function studentSubjectCombination(student) {
  // Student profiles may store the broad department and its option separately.
  // Combine every supported field so "Science" does not hide "Food and Nutrition".
  const combined = [
    student?.department, student?.stream, student?.subjectCombination,
    student?.scienceOption, student?.departmentOption, student?.courseCombination
  ].map(value => String(value || "").trim()).filter(Boolean).join(" ").toLowerCase();
  if (combined.includes("agricultural")) return "science_agricultural_science";
  if (combined.includes("food and nutrition") || combined.includes("food & nutrition") || combined.includes("food-nutrition")) return "science_food_and_nutrition";
  if (/\bscience\b/.test(combined)) return "science";
  if (/\barts?\b/.test(combined)) return "arts";
  if (/\bcommercial\b|\bcommerce\b/.test(combined)) return "commercial";
  return normalizeDepartment(combined);
}

function studentDepartmentLabel(student) {
  const direct = String(student?.subjectCombination || student?.courseCombination || "").trim();
  const department = String(student?.department || student?.stream || "").trim();
  const option = String(student?.scienceOption || student?.departmentOption || "").trim();
  if (direct && (direct.toLowerCase().includes("agricultural") ||
      direct.toLowerCase().includes("food and nutrition") ||
      direct.toLowerCase().includes("food & nutrition"))) return direct;
  const base = department || direct;
  if (base && option && !base.toLowerCase().includes(option.toLowerCase())) {
    return `${base} - ${option}`;
  }
  return direct || base || option || "";
}

function normalizeResultTerm(value) {
  const term = String(value || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (/^(first|1st|1)( term)?$/.test(term)) return "first";
  if (/^(second|2nd|2)( term)?$/.test(term)) return "second";
  if (/^(third|3rd|3)( term)?$/.test(term)) return "third";
  return term;
}

function resultSettingsId(scope, className, term, session) {
  return [scope || "all", className ? canonicalClassName(className) : "school", normalizeResultTerm(term), session || ""]
    .map(x => String(x).trim().toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,""))
    .join("__").slice(0,140);
}

async function getClassResultSettings(env, className, term, session) {
  const classId = resultSettingsId("class", className, term, session);
  const schoolId = resultSettingsId("school", "all", term, session);
  const [classSettings, schoolSettings] = await Promise.all([
    getDocument(env, "classResultSettings", classId),
    getDocument(env, "classResultSettings", schoolId)
  ]);
  return {
    headTeacherComment: classSettings?.headTeacherComment || "",
    principalComment: schoolSettings?.principalComment || "",
    principalName: schoolSettings?.principalName || "",
    nextTerm: schoolSettings?.nextTerm || "",
    resumptionDate: schoolSettings?.resumptionDate || ""
  };
}

async function saveClassResultSettings(env, actor, payload) {
  const role = normalizeRole(actor.role);
  if (!["control", "class_teacher"].includes(role)) {
    throw new Error("Only Control or the assigned Class Teacher can save result comments.");
  }

  const className = String(payload.className || "").trim();
  const term = String(payload.term || "").trim();
  const session = String(payload.session || payload.academicSession || "").trim();
  if (!className || !term || !session) throw new Error("Class, term and session are required.");
  if (role === "class_teacher" && !classTeacherOwnsClass(actor, className)) {
    throw new Error("Only the Class Teacher Of assignment can update this class result comment.");
  }

  const school = normalizeSchool(payload.school || actor.school || "all");
  const values = payload.settings || {};
  const now = new Date().toISOString();
  const classId = resultSettingsId("class", className, term, session);
  const schoolId = resultSettingsId("school", "all", term, session);

  const oldClass = await getDocument(env, "classResultSettings", classId);
  const classRecord = {
    ...(oldClass || {}),
    id: classId,
    scope: "class",
    className,
    term,
    session,
    school: school || "all",
    headTeacherComment: String(values.headTeacherComment ?? oldClass?.headTeacherComment ?? "").slice(0, 2000),
    updatedAt: now,
    updatedBy: actor.uid || actor.id || actor.loginCode || ""
  };

  if (role === "class_teacher") {
    // Class Teachers may edit only their class-level head-teacher comment.
    await firestoreBatchSet(env, "classResultSettings", [{ id: classId, data: classRecord }]);
    const schoolRecord = await getDocument(env, "classResultSettings", schoolId);
    return {
      settings: {
        headTeacherComment: classRecord.headTeacherComment,
        principalComment: schoolRecord?.principalComment || "",
        principalName: schoolRecord?.principalName || "",
        nextTerm: schoolRecord?.nextTerm || "",
        resumptionDate: schoolRecord?.resumptionDate || ""
      },
      message: "Class teacher comment saved. School-wide principal details remain under Control access."
    };
  }

  const oldSchool = await getDocument(env, "classResultSettings", schoolId);
  const schoolRecord = {
    ...(oldSchool || {}),
    id: schoolId,
    scope: "school",
    term,
    session,
    school: "all",
    principalComment: String(values.principalComment ?? oldSchool?.principalComment ?? "").slice(0, 2000),
    principalName: String(values.principalName ?? oldSchool?.principalName ?? "").slice(0, 160),
    nextTerm: String(values.nextTerm ?? oldSchool?.nextTerm ?? "").slice(0, 120),
    resumptionDate: String(values.resumptionDate ?? oldSchool?.resumptionDate ?? "").slice(0, 120),
    updatedAt: now,
    updatedBy: actor.uid || actor.id || actor.loginCode || ""
  };

  await firestoreBatchSet(env, "classResultSettings", [
    { id: classId, data: classRecord },
    { id: schoolId, data: schoolRecord }
  ]);

  return {
    settings: {
      headTeacherComment: classRecord.headTeacherComment,
      principalComment: schoolRecord.principalComment,
      principalName: schoolRecord.principalName,
      nextTerm: schoolRecord.nextTerm,
      resumptionDate: schoolRecord.resumptionDate
    },
    message: "Class and school-wide result settings saved."
  };
}

function subjectRegisterId(school, className, department="", term="", session="") {
  return [school || "college", canonicalClassName(className), department ? normalizeDepartment(department) : "all", term ? normalizeResultTerm(term) : "all_terms", session || "all_sessions"]
    .map(x => String(x).trim().toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,""))
    .join("__").slice(0,140);
}

function defaultSubjectCount(school, className) {
  const c = String(className || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (school === "primary") {
    if (/playground|pre.?nursery|nursery 1|nursery one/.test(c)) return 8;
    if (/nursery 2|kg/.test(c)) return 13;
    if (/basic [1-3]/.test(c)) return 13;
    if (/basic 4|basic 5/.test(c)) return 15;
  }
  if (/^jss ?1$/.test(c)) return 15;
  if (/^jss ?[23]$/.test(c)) return 18;
  if (/^ss ?1$/.test(c)) return 14;
  if (/^ss ?2$/.test(c)) return 13;
  if (/^ss ?3$/.test(c)) return 9;
  return 0;
}

async function getClassSubjectRegister(env, school, className, department="", term="", session="") {
  const isSenior = /^SS\s*[123]/i.test(String(className || ""));
  // Senior College must always resolve the student's exact department.
  // Never fall back to a school-wide or class-wide register for SS1–SS3.
  if (isSenior && !String(department || "").trim()) return null;

  const exact = await getDocument(env, "classSubjectRegisters", subjectRegisterId(school, className, department, term, session));
  if (exact?.subjects?.length) return exact;

  // Preserve legacy department-specific registers, but never cross departments.
  const legacy = await getDocument(env, "classSubjectRegisters", subjectRegisterId(school, className, department));
  if (legacy?.subjects?.length && !legacy.term && !legacy.session) return legacy;

  // Non-senior legacy registers may be class-wide. Senior classes may not.
  if (!isSenior && String(department || "").trim()) {
    const classLegacy = await getDocument(env, "classSubjectRegisters", subjectRegisterId(school, className));
    if (classLegacy?.subjects?.length && !classLegacy.term && !classLegacy.session && !classLegacy.department) return classLegacy;
  }
  if (!isSenior && !String(department || "").trim()) return legacy?.subjects?.length && !legacy.term && !legacy.session ? legacy : null;
  return null;
}

function sharedSubjectClassNames(className) {
  const key = canonicalClassName(className).trim().toLowerCase().replace(/\s+/g, " ");
  if (/^(nursery 2|kg)$/.test(key)) {
    return ["Nursery 2", "KG"];
  }
  if (/^(nursery 3|jg)$/.test(key)) {
    return ["Nursery 3", "JG"];
  }
  if (/^basic [1-3]$/.test(key)) {
    return ["Basic 1", "Basic 2", "Basic 3"];
  }
  if (/^basic (4|5|5a|5b)$/.test(key)) {
    return ["Basic 4", "Basic 5A", "Basic 5B"];
  }
  if (/^jss ?[23]$/.test(key)) {
    return ["JSS 2", "JSS 3"];
  }
  // JSS1 has its own register. JSS2 and JSS3 share one register. SS1–SS3 are also independent by department.
  return [canonicalClassName(className)];
}

async function saveClassSubjectRegister(env, actor, payload) {
  const role = normalizeRole(actor.role);
  const className = String(payload.className || "").trim();
  const school = normalizeSchool(payload.school || actor.school || (/^(JSS|SS)/i.test(className) ? "college" : "primary"));
  const department = String(payload.department || "").trim();
  const term = String(payload.term || "").trim();
  const session = String(payload.session || payload.academicSession || "").trim();

  if (!className || !school || !term || !session) {
    throw new Error("School, class, term and session are required.");
  }
  if (/^SS\s*[123]/i.test(className) && !department) {
    throw new Error("Select the Senior College department before saving its subject list.");
  }
  if (role !== "control") {
    throw new Error("Only Control can manage class subject registers. Class Teachers can review results and upload their assigned class scores.");
  }

  const subjectMap = new Map();
  for (const raw of (Array.isArray(payload.subjects) ? payload.subjects : [])) {
    const name = String(raw || "").trim();
    const key = name.toLowerCase();
    if (name && key !== "other" && !subjectMap.has(key)) {
      subjectMap.set(key, name.slice(0, 120));
    }
  }
  const subjects = [...subjectMap.values()];
  if (!subjects.length) {
    throw new Error("Enter at least one subject. 'Other' is not counted as a subject.");
  }
  // Control can apply a shared list to the defined class groups. A Class Teacher
  // may only update the register for their own homeroom class.
  let requestedClasses = sharedSubjectClassNames(className);

  const classDocs = role === "control" ? await listClasses(env, school) : [];
  const classNameMap = new Map(classDocs
    .filter(item => item.active !== false)
    .map(item => [
      canonicalClassName(item.name || item.className || "").trim().toLowerCase(),
      canonicalClassName(item.name || item.className || "")
    ])
    .filter(([key, value]) => key && value));

  const selectedClassKey = canonicalClassName(className).trim().toLowerCase();
  const missingClasses = [];
  let targetClasses = requestedClasses.map(name => {
    const key = canonicalClassName(name).trim().toLowerCase();
    const found = classNameMap.get(key);
    if (!found) {
      if (key !== selectedClassKey) missingClasses.push(name);
      return "";
    }
    return found;
  }).filter(Boolean);

  if (!targetClasses.some(name =>
    canonicalClassName(name).trim().toLowerCase() === canonicalClassName(className).trim().toLowerCase()
  )) {
    targetClasses.unshift(canonicalClassName(className));
  }
  targetClasses = [...new Map(targetClasses.map(name => [
    canonicalClassName(name).trim().toLowerCase(), name
  ])).values()];

  const now = new Date().toISOString();
  const historyWrites = [];
  const registerWrites = [];
  const records = [];

  for (const targetClass of targetClasses) {
    const id = subjectRegisterId(school, targetClass, department, term, session);
    const existing = await getDocument(env, "classSubjectRegisters", id);

    // Preserve each previous register as a separate historical record.
    // Existing student scores are never deleted or modified by a register update.
    if (existing && Array.isArray(existing.subjects) && existing.subjects.length) {
      const historyId = `${id}__${String(existing.updatedAt || existing.createdAt || now).replace(/[^a-zA-Z0-9]/g, "_")}`;
      historyWrites.push({
        id: historyId,
        data: {
          id: historyId,
          registerId: id,
          school,
          className: targetClass,
          department,
          term,
          session,
          subjects: existing.subjects,
          subjectCount: existing.subjects.length,
          savedAt: existing.updatedAt || existing.createdAt || now
        }
      });
    }

    const record = {
      id,
      school,
      className: targetClass,
      department,
      term,
      session,
      subjects,
      subjectCount: subjects.length,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      updatedBy: actor.uid || actor.id || actor.loginCode || ""
    };
    records.push(record);
    registerWrites.push({ id, data: record });
  }

  if (historyWrites.length) {
    await firestoreBatchSet(env, "classSubjectRegisterHistory", historyWrites);
  }
  await firestoreBatchSet(env, "classSubjectRegisters", registerWrites);

  const appliedClasses = records.map(record => record.className);
  const selectedRegister = records.find(record =>
    canonicalClassName(record.className).trim().toLowerCase() === canonicalClassName(className).trim().toLowerCase()
  ) || records[0];

  let message = role === "control" && appliedClasses.length > 1
    ? `Saved the same ${subjects.length}-subject list for ${appliedClasses.join(", ")}.`
    : `Saved ${subjects.length} subjects for ${className}.`;
  if (missingClasses.length) {
    message += ` These group classes were not found in Class Directory and were not updated: ${missingClasses.join(", ")}.`;
  }
  message += " Previous register history and saved student results have been preserved.";

  return {
    register: selectedRegister,
    registers: records,
    appliedClasses,
    missingClasses,
    message
  };
}

function hasResultScore(value, minimum, maximum) {
  if (value === null || value === undefined || String(value).trim() === "") return false;
  const score = Number(value);
  return Number.isFinite(score) && score >= minimum && score <= maximum;
}

async function getClassTeacherResultReview(env, actor, payload) {
  const className = String(payload.className || "").trim();
  const term = String(payload.term || "").trim();
  const session = String(payload.session || payload.academicSession || "").trim();
  const school = normalizeSchool(payload.school || actor.school || ( /^(JSS|SS)/i.test(className) ? "college" : "primary"));
  if (!className || !term) throw new Error("Class and term are required.");
  const reviewRole = normalizeRole(actor.role);
  if (reviewRole !== "control") {
    if (reviewRole !== "class_teacher" || !classTeacherOwnsClass(actor, className)) {
      throw new Error("Only the assigned Class Teacher Of this class can review its full class result.");
    }
  }

  const [allStudents, allResults] = await Promise.all([
    listDocumentsByClass(env, "students", className),
    listDocumentsByClass(env, "studentResults", className)
  ]);
  const classKey = canonicalClassName(className).trim().toLowerCase();
  const requestedDepartment = String(payload.department || "").trim();
  const requestedCombination = normalizeDepartment(requestedDepartment);
  const classStudents = allStudents.filter(st => {
    if (canonicalClassName(st.className || st.class).trim().toLowerCase() !== classKey || st.active === false || (school && normalizeSchool(st.school) && normalizeSchool(st.school) !== school)) return false;
    if (!requestedDepartment) return true;
    const actual = studentSubjectCombination(st);
    if (requestedCombination === "science_agricultural_science" || requestedCombination === "science_food_and_nutrition") return actual === requestedCombination;
    return actual === requestedCombination;
  });
  const classResults = allResults.filter(r =>
    canonicalClassName(r.className || r.class).trim().toLowerCase() === classKey &&
    normalizeResultTerm(r.term) === normalizeResultTerm(term) &&
    (!session || String(r.session || "").trim().toLowerCase() === session.toLowerCase()) &&
    (!school || !normalizeSchool(r.school) || normalizeSchool(r.school) === school)
  );

  const isSeniorClass = /^SS\s*[123]/i.test(className);
  const departmentKeys = isSeniorClass
    ? [...new Set(classStudents.map(studentSubjectCombination).filter(Boolean))]
    : [""];
  const registersByDepartment = new Map();
  await Promise.all(departmentKeys.map(async department => {
    registersByDepartment.set(department, await getClassSubjectRegister(env, school, className, department, term, session));
  }));

  const resultByStudent = new Map();
  for (const result of classResults) {
    const keys = resultStudentKeys(result);
    for (const key of keys) {
      if (!resultByStudent.has(key)) resultByStudent.set(key, []);
      resultByStudent.get(key).push(result);
    }
  }
  const rows = classStudents.map(student => {
    const keys = resultStudentKeys(student);
    const unique = new Map();
    for (const key of keys) for (const r of (resultByStudent.get(key) || [])) unique.set(r.resultId || `${r.subject}_${r.studentId}`, r);
    const matchedResults = [...unique.values()];
    const latestBySubject = new Map();
    for (const result of matchedResults) {
      const key = String(result.subject || "").trim().toLowerCase();
      if (!key) continue;
      const previous = latestBySubject.get(key);
      if (!previous || String(result.updatedAt || result.createdAt || "") >= String(previous.updatedAt || previous.createdAt || "")) latestBySubject.set(key, result);
    }
    const results = [...latestBySubject.values()];
    const departmentKey = studentSubjectCombination(student);
    const isSenior = /^SS\s*[123]/i.test(className);
    const register = registersByDepartment.get(isSenior ? departmentKey : "") || null;
    const expectedSubjects = Array.isArray(register?.subjects)
      ? register.subjects.filter(x => String(x).trim() && String(x).trim().toLowerCase() !== "other")
      : [];
    const expectedCount = register ? expectedSubjects.length : null;
    const completeRows = results.filter(r => hasResultScore(r.ca, 0, 40) && hasResultScore(r.exam, 0, 60));
    const completedSubjectNames = new Set(completeRows.map(r => String(r.subject || "").trim().toLowerCase()).filter(Boolean));
    const completedCount = register
      ? expectedSubjects.filter(subject => completedSubjectNames.has(String(subject).trim().toLowerCase())).length
      : null;
    const missingSubjects = register
      ? expectedSubjects.filter(subject => !completedSubjectNames.has(String(subject).trim().toLowerCase()))
      : [];
    const countedRows = expectedSubjects.length
      ? results.filter(r => expectedSubjects.some(subject => String(subject).trim().toLowerCase() === String(r.subject || "").trim().toLowerCase()))
      : results.filter(r => String(r.subject || "").trim().toLowerCase() !== "other");
    const completedRows = countedRows.filter(r => hasResultScore(r.ca, 0, 40) && hasResultScore(r.exam, 0, 60));
    const total = completedRows.reduce((sum, r) => sum + Number(r.total ?? (Number(r.ca || 0) + Number(r.exam || 0))), 0);
    const average = completedRows.length ? total / completedRows.length : null;
    const latestMeta = [...results].sort((a,b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")))[0] || {};
    const visibleResults = (expectedSubjects.length
      ? results.filter(r => expectedSubjects.some(subject => String(subject).trim().toLowerCase() === String(r.subject || "").trim().toLowerCase()))
      : results).filter(r => String(r.subject || "").trim().toLowerCase() !== "other");
    const dobValue = student.dateOfBirth || student.dob || student.birthDate || "";
    let calculatedAge = "";
    if (dobValue) {
      const dob = new Date(dobValue);
      if (!Number.isNaN(dob.getTime())) {
        const today = new Date();
        calculatedAge = today.getFullYear() - dob.getFullYear();
        if (today.getMonth() < dob.getMonth() || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())) calculatedAge--;
      }
    }
    const studentId = keys[0] || "";
    return {
      ...student,
      studentId, studentName: student.studentName || student.name || student.fullName || "",
      admissionNumber: student.admissionNumber || student.admissionNo || student.registrationNumber || "",
      className: student.className || student.class || className,
      arm: student.arm || student.classArm || "",
      department: studentDepartmentLabel(student),
      gender: student.gender || student.sex || "", dateOfBirth: student.dateOfBirth || student.dob || student.birthDate || "",
      age: student.age ?? student.studentAge ?? (calculatedAge !== "" ? calculatedAge : ""),
      house: student.house || student.houseName || "",
      attendance: student.attendance || student.attendanceRecord || "",
      attendanceRecord: student.attendanceRecord || student.attendance || {},
      presentDays: student.presentDays ?? student.daysPresent ?? student.timesPresent ?? student.attendanceRecord?.present ?? student.attendanceRecord?.presentDays ?? student.attendance?.present ?? student.attendance?.presentDays,
      absentDays: student.absentDays ?? student.daysAbsent ?? student.timesAbsent ?? student.attendanceRecord?.absent ?? student.attendanceRecord?.absentDays ?? student.attendance?.absent ?? student.attendance?.absentDays,
      schoolDays: student.schoolDays ?? student.timesSchoolOpened ?? student.schoolOpened ?? student.daysSchoolOpened ?? student.attendanceRecord?.opened ?? student.attendanceRecord?.schoolDays ?? student.attendance?.opened ?? student.attendance?.schoolDays,
      timesSchoolOpened: student.timesSchoolOpened ?? student.schoolOpened ?? student.schoolDays ?? student.daysSchoolOpened ?? "",
      photo: student.photo || student.passport || student.passportUrl || student.photoUrl || student.studentPhoto || "",
      results: visibleResults, subjectCount: visibleResults.length, expectedSubjectCount: expectedCount,
      completedSubjectCount: completedCount, missingSubjects, registeredSubjects: expectedSubjects,
      subjectRegisterConfigured: Boolean(register), totalScore: completedRows.length ? total : null,
      average: average === null ? null : Number(average.toFixed(1)),
      complete: Boolean(register) && expectedCount > 0 && completedCount >= expectedCount,
      nextTerm: student.nextTerm || student.nextTermBegins || student.resumptionDate || latestMeta.nextTerm || latestMeta.resumptionDate || "",
      resumptionDate: student.resumptionDate || student.nextTerm || student.nextTermBegins || latestMeta.resumptionDate || latestMeta.nextTerm || "",
      teacherRemark: student.teacherRemark || student.classTeacherRemark || "",
      headTeacherComment: latestMeta.headTeacherComment || latestMeta.teacherHeadComment || "",
      principalComment: latestMeta.principalComment || student.principalComment || "",
      principalName: student.principalName || student.headTeacherName || latestMeta.principalName || ""
    };
  });
  const allExpectedConfigured = rows.length > 0 && rows.every(r => r.subjectRegisterConfigured && Number(r.expectedSubjectCount) > 0);
  const finalized = classResults.length > 0 &&
    classResults.every(item => item.status === "finalized") &&
    rows.length > 0 && rows.every(item => item.complete);
  const settings = await getClassResultSettings(env, className, term, session);
  return { className, term, session, school, settings, status: finalized ? "Finalized" : "Review", students: rows,
    subjectRegisterConfigured: rows.length > 0 && rows.every(r => r.subjectRegisterConfigured),
    subjectCountSource: "registered subject list",
    needsSubjectRegister: rows.length === 0 || !rows.every(r => r.subjectRegisterConfigured),
    allExpectedConfigured };
}

async function finalizeClassResult(
  env,
  actor,
  payload
) {
  const className =
    String(payload.className || "").trim();

  const term =
    String(payload.term || "").trim();

  const session =
    String(
      payload.session ||
      payload.academicSession ||
      ""
    ).trim();
  const school = normalizeSchool(payload.school || actor.school || (/^(JSS|SS)/i.test(className) ? "college" : "primary"));

  if (!className || !term) {
    throw new Error(
      "Class and term are required."
    );
  }

  const finalizeRole = normalizeRole(actor.role);

  if (finalizeRole !== "control") {
    if (finalizeRole !== "class_teacher") {
      throw new Error(
        "Only the Class Teacher can finalize a class result."
      );
    }

    if (!classTeacherOwnsClass(actor, className)) {
      throw new Error("Only the assigned Class Teacher Of this class can finalize its result.");
    }
  }

  const results = await listDocumentsByClass(env, "studentResults", className);

  const matching =
    results.filter(
      item =>
        canonicalClassName(item.className || item.class)
          .trim()
          .toLowerCase() === canonicalClassName(className).trim().toLowerCase() &&
        (!normalizeSchool(item.school) || normalizeSchool(item.school) === school) &&
        normalizeResultTerm(item.term) === normalizeResultTerm(term) &&
        (
          !session ||
          String(item.session || "")
            .trim()
            .toLowerCase() === session.toLowerCase()
        )
    );

  if (!matching.length) {
    throw new Error(
      "There are no saved subject results to finalize."
    );
  }

  const review = await getClassTeacherResultReview(env, actor, payload);
  if (!(review.students || []).length) {
    throw new Error("No active students were found for this class. Nothing was finalized.");
  }
  const incompleteStudents = (review.students || []).filter(student => !student.complete);
  if (incompleteStudents.length) {
    throw new Error(
      `Cannot finalize yet. ${incompleteStudents.length} student(s) still have missing subject scores against the registered subject count.`
    );
  }

  const now = new Date().toISOString();

  // Finalize in bounded Firestore batch writes; avoid one PATCH + GET per score.
  const finalizedRecords = matching.map(result => ({
    ...result,
    status: "finalized",
    finalizedAt: now,
    finalizedBy: actor.uid || actor.id || ""
  }));
  for (let i = 0; i < finalizedRecords.length; i += 400) {
    await firestoreBatchSet(env, "studentResults", finalizedRecords.slice(i, i + 400).map(result => ({
      id: result.resultId || result.id,
      data: result
    })));
  }

  return {
    className,
    term,
    session,
    finalizedCount: matching.length,
    status: "Finalized"
  };
}

function resultTermRank(term) {
  const t = String(term || "").toLowerCase();
  if (/first|1st/.test(t)) return 1;
  if (/second|2nd/.test(t)) return 2;
  if (/third|3rd/.test(t)) return 3;
  return 0;
}

function resultRecordDate(item) {
  return String(item.updatedAt || item.createdAt || item.timestamp || "");
}

function buildStudentResultRows(allRows, currentTerm) {
  const currentRank = resultTermRank(currentTerm);
  const bySubject = new Map();

  for (const row of allRows) {
    const subject = String(row.subject || "").trim();
    if (!subject || subject.toLowerCase() === "other") continue;
    const rank = resultTermRank(row.term);
    if (!rank || (currentRank && rank > currentRank)) continue;
    const key = subject.toLowerCase();
    if (!bySubject.has(key)) bySubject.set(key, { subject });
    const item = bySubject.get(key);
    const total = Number(row.total ?? ((Number(row.ca) || 0) + (Number(row.exam) || 0)));
    const percentage = Number.isFinite(total) ? total : "";
    if (rank === currentRank || (!currentRank && rank === 3)) {
      item.ca = row.ca ?? "";
      item.exam = row.exam ?? "";
      item.total = total;
      item.grade = row.grade || resultGrade(total, row.section || "senior");
      item.remark = row.remark || resultRemark(item.grade);
      item.position = row.position ?? "";
      item.currentTerm = row.term || currentTerm || "";
      item.session = row.session || "";
    }
    if (rank === 1) item.firstTerm = percentage;
    if (rank === 2) item.secondTerm = percentage;
    if (rank === 3) item.thirdTerm = percentage;
  }

  return [...bySubject.values()]
    .filter(x => x.ca !== undefined || x.exam !== undefined || x.total !== undefined)
    .sort((a,b) => a.subject.localeCompare(b.subject));
}

async function getStudentResultsByAccessCode(
  env,
  accessCode,
  school
) {
  const code = String(accessCode || "").trim().toUpperCase();
  if (!code) throw new Error("Result Access Code is required.");

  const students = await firestoreQueryByField(env, "students", "resultAccessCode", code);
  const requestedSchool = normalizeSchool(school);
  const student = students.find(item =>
    String(item.resultAccessCode || "").trim().toUpperCase() === code &&
    item.active !== false &&
    (!requestedSchool || normalizeSchool(item.school) === requestedSchool)
  );
  if (!student) throw new Error("Invalid Result Access Code.");

  const studentKeys = resultStudentKeys(student);
  const primaryStudentKey = String(student.studentId || student.id || student.uid || "").trim();
  const resultRows = primaryStudentKey
    ? await firestoreQueryByField(env, "studentResults", "studentId", primaryStudentKey)
    : [];
  const studentResults = resultRows.filter(item =>
    resultStudentKeys(item).some(key => studentKeys.includes(key)) && item.status === "finalized"
  );

  if (!studentResults.length) throw new Error("This student's result has not been finalized yet.");

  studentResults.sort((a,b) => {
    const sessionCompare = String(a.session || "").localeCompare(String(b.session || ""));
    if (sessionCompare) return sessionCompare;
    return resultTermRank(a.term) - resultTermRank(b.term);
  });

  const latest = studentResults[studentResults.length - 1];
  const section = normalizeResultSection(latest?.section, student.school, student.className);
  const currentTerm = latest?.term || "";
  const currentSession = latest?.session || "";
  const currentRows = studentResults.filter(item => String(item.session || "") === String(currentSession));
  let results = buildStudentResultRows(currentRows, currentTerm);
  const register = await getClassSubjectRegister(
    env,
    normalizeSchool(student.school),
    student.className || student.class || "",
    studentSubjectCombination(student),
    currentTerm,
    currentSession
  );
  if (register?.subjects?.length) {
    const expected = new Set(register.subjects.map(x => String(x).trim().toLowerCase()).filter(x => x && x !== "other"));
    results = results.filter(row => expected.has(String(row.subject || "").trim().toLowerCase()));
  }
  const schoolName = section === "primary" ? "BALAD NURSERY AND PRIMARY SCHOOLS" : "BALAD COMPREHENSIVE COLLEGE";
  const settings = await getClassResultSettings(env, student.className || student.class || "", currentTerm, currentSession);

  return {
    student: { ...student, admissionNumber: student.admissionNumber || "" },
    results,
    section,
    schoolName,
    session: currentSession,
    term: currentTerm,
    accessCode: code,
    teacherRemark: student.teacherRemark || latest?.teacherRemark || "",
    headTeacherComment: settings.headTeacherComment || latest?.headTeacherComment || "",
    principalComment: settings.principalComment || latest?.principalComment || "",
    nextTerm: settings.nextTerm || latest?.nextTerm || "",
    resumptionDate: settings.resumptionDate || latest?.resumptionDate || "",
    principalName: settings.principalName || latest?.principalName || "",
    psychomotor: latest?.psychomotor || [],
    affective: latest?.affective || []
  };
}

/* ============================================================
   DASHBOARD SUMMARY
============================================================ */

async function dashboardSummary(
  env
) {

  const staff =
    await listStaff(env);

  const students =
    await listStudents(env);

  return {

    staff: {

      total:
        staff.length,

      active:
        staff.filter(
          x => x.active
        ).length
    },

    students: {

      total:
        students.length,

      active:
        students.filter(
          x =>
            x.active !== false
        ).length
    }
  };
}


/* ============================================================
   RESET STAFF SETUP
============================================================ */

async function resetStaffSetup(
  env,
  actor
) {

  const staff =
    await listStaff(env);

  const removable =
    staff.filter(
      item =>
        normalizeRole(
          item.role
        ) !== "control"
    );

  const uids =
    removable
      .map(
        item =>
          item.uid ||
          item.id
      )
      .filter(Boolean);

  if (uids.length) {

    await deleteAuthUsers(
      env,
      uids
    );
  }

  for (
    const item
    of removable
  ) {

    await deleteDocument(
      env,
      "staff",
      item.uid ||
      item.id
    );
  }

  await logStaffHistory(
    env,
    "staff_setup_reset",
    actor,
    null,
    {
      removedCount:
        removable.length
    }
  );

  return {

    removedCount:
      removable.length,

    removed:
      removable.map(
        item => ({
          uid:
            item.uid ||
            item.id,

          loginCode:
            item.loginCode ||
            item.staffCode ||
            "",

          name:
            item.name ||
            ""
        })
      ),

    kept:
      staff.length -
      removable.length,

    message:
      "All non-control staff accounts and profiles were reset. The Control account was kept."
  };
}


async function resetCollegeStaffSetup(env, actor) {
  const staff = await listStaff(env, "college");
  const removable = staff.filter(item => normalizeRole(item.role) !== "control");
  const uids = removable.map(item => item.uid || item.id).filter(Boolean);

  if (uids.length) await deleteAuthUsers(env, uids);
  for (const item of removable) {
    await deleteDocument(env, "staff", item.uid || item.id);
  }

  await logStaffHistory(env, "college_staff_setup_reset", actor, null, { removedCount: removable.length });
  return {
    removedCount: removable.length,
    removed: removable.map(item => ({
      uid: item.uid || item.id,
      loginCode: item.loginCode || item.staffCode || "",
      name: item.name || ""
    })),
    message: "All non-control College staff accounts and profiles were reset. CONTROL001 and Nursery & Primary staff were kept."
  };
}

/* ============================================================
   ACTION ROUTER
============================================================ */

/* ============================================================
   STUDENT ID CARD + GATE ATTENDANCE
============================================================ */

async function findStudentByScanCode(env, code) {
  const value = String(code || "").trim();
  if (!value) throw new Error("Scan code is required.");
  const students = await listDocuments(env, "students");
  return students.find(s => String(s.scanCode || "").trim() === value) || null;
}

async function getTodayStudentAttendance(env, studentId) {
  const rows = await listDocuments(env, "studentAttendance");
  const day = new Date().toISOString().slice(0, 10);
  return rows
    .filter(r => String(r.studentId || "") === String(studentId || "") && String(r.date || "") === day)
    .sort((a,b) => String(a.updatedAt || a.createdAt || "").localeCompare(String(b.updatedAt || b.createdAt || "")))[0] || null;
}

async function sendParentAttendanceMessage(env, student, event) {
  const phone = String(student.guardianPhone || "").trim();
  const parent = String(student.guardianName || "Parent/Guardian").trim();
  const name = String(student.studentName || "Student").trim();
  const time = new Date().toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" });
  const action = event === "arrival" ? "arrived at school" : "left school";
  const message = `BALAD Private Schools: ${name} has ${action}. Time: ${time}.`;

  const notification = {
    studentId: student.studentId,
    studentName: name,
    parentName: parent,
    phone,
    event,
    message,
    channel: "sms",
    status: "queued",
    createdAt: new Date().toISOString()
  };

  const notificationId = Date.now().toString(36).toUpperCase() + "-" + randomCode(6);

  if (phone && envValue(env, "TERMII_API_KEY") && envValue(env, "TERMII_SENDER_ID")) {
    let normalized = phone.replace(/[^0-9+]/g, "");
    if (normalized.startsWith("0")) normalized = "234" + normalized.slice(1);
    if (normalized.startsWith("+")) normalized = normalized.slice(1);
    const apiKey = envValue(env, "TERMII_API_KEY");
    const sender = envValue(env, "TERMII_SENDER_ID");
    const response = await fetch("https://api.ng.termii.com/api/sms/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: normalized,
        from: sender,
        sms: message,
        type: "plain",
        channel: "generic",
        api_key: apiKey
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.code === "020") {
      notification.status = "failed";
      notification.providerResponse = data;
    } else {
      notification.status = "sent";
      notification.providerResponse = data;
    }
  } else {
    notification.status = phone ? "queued_provider_not_configured" : "no_parent_phone";
  }

  await setDocument(env, "parentNotifications", notificationId, notification);
  return notification;
}

async function recordStudentScan(env, actor, input) {
  const code = String(input.scanCode || input.code || "").trim();
  const student = await findStudentByScanCode(env, code);
  if (!student) throw new Error("Student ID barcode was not recognised.");
  if (student.active === false) throw new Error("This student's ID card is inactive.");

  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const existing = await getTodayStudentAttendance(env, student.studentId);
  const event = existing && existing.arrivalAt && !existing.departureAt ? "departure" : "arrival";

  if (existing && event === "arrival" && existing.arrivalAt) {
    const age = now.getTime() - new Date(existing.arrivalAt).getTime();
    if (age < 60000) throw new Error("This student's arrival was just recorded. Please wait before scanning again.");
  }

  const attendanceId = existing?.id || `${day}_${student.studentId}`;
  const data = existing || {
    id: attendanceId,
    studentId: student.studentId,
    studentName: student.studentName,
    school: student.school,
    className: student.className,
    date: day,
    arrivalAt: "",
    departureAt: "",
    createdAt: now.toISOString()
  };

  if (event === "arrival") data.arrivalAt = now.toISOString();
  else data.departureAt = now.toISOString();
  data.updatedAt = now.toISOString();

  await setDocument(env, "studentAttendance", attendanceId, data);

  const notification = await sendParentAttendanceMessage(env, student, event);

  await logAudit(env, `student_${event}_scan`, actor, "studentAttendance", attendanceId, {
    studentId: student.studentId,
    studentName: student.studentName,
    school: student.school,
    className: student.className,
    notificationStatus: notification.status
  });

  return { student, attendance: data, event, notification };
}

async function listStudentAttendance(env, input = {}) {
  const day = String(input.date || new Date().toISOString().slice(0, 10)).trim();
  const school = normalizeSchool(input.school);
  const rows = (await listDocuments(env, "studentAttendance"))
    .filter(r => String(r.date || "") === day && (!school || normalizeSchool(r.school) === school))
    .sort((a,b) => String(a.studentName || "").localeCompare(String(b.studentName || "")));
  return { date: day, attendance: rows };
}



async function notificationTokenId(token) {
  const bytes = new TextEncoder().encode(String(token || ""));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function registerParentNotificationToken(env, input, request) {
  const token = String(input.token || "").trim();
  if (!token || token.length < 20) {
    throw new Error("A valid notification registration token is required.");
  }

  const id = await notificationTokenId(token);
  const existing = await getDocument(env, "parentNotificationTokens", id);
  const now = new Date().toISOString();

  const record = {
    token,
    active: true,
    platform: String(input.platform || "web").slice(0, 30),
    userAgent: String(
      input.userAgent ||
      request.headers.get("User-Agent") ||
      ""
    ).slice(0, 500),
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  await setDocument(env, "parentNotificationTokens", id, record);

  return {
    registered: true,
    id,
    active: true
  };
}

async function sendFcmNotification(env, token, title, message, link = "/index.html") {
  const accessToken = await googleAccessToken(env);
  const projectId = envValue(env, "FIREBASE_PROJECT_ID", PROJECT_ID);
  let targetUrl = String(link || "/index.html").trim() || "/index.html";

  try {
    targetUrl = new URL(targetUrl, "https://baladprivateschools.com").toString();
  } catch {
    targetUrl = "https://baladprivateschools.com/index.html";
  }

  const result = await fetch(
    "https://fcm.googleapis.com/v1/projects/" +
      encodeURIComponent(projectId) +
      "/messages:send",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + accessToken
      },
      body: JSON.stringify({
        message: {
          token,
          notification: {
            title,
            body: message,
            click_action: targetUrl
          },
          webpush: {
            fcmOptions: {
              link: targetUrl
            }
          }
        }
      })
    }
  );

  const data = await result.json().catch(() => ({}));

  if (!result.ok) {
    const errorCode = String(
      data?.error?.details?.find?.(
        item => item?.errorCode
      )?.errorCode ||
      data?.error?.status ||
      ""
    ).toUpperCase();

    const errorMessage = String(
      data?.error?.message ||
      "FCM notification send failed."
    );

    const invalid =
      errorCode === "UNREGISTERED" ||
      errorCode === "INVALID_ARGUMENT" &&
      /registration token|token/i.test(errorMessage);

    return {
      ok: false,
      invalid,
      error: errorMessage
    };
  }

  return {
    ok: true,
    messageId: data.name || ""
  };
}

async function getParentNotificationSummary(env) {
  const rows = await listDocuments(env, "parentNotificationTokens");
  const active = rows.filter(item => item.active !== false);

  return {
    registered: rows.length,
    active: active.length,
    inactive: rows.length - active.length
  };
}

async function sendParentNotification(env, actor, input) {
  const title = String(input.title || "").trim();
  const message = String(input.message || "").trim();
  const link = String(input.link || "/index.html").trim() || "/index.html";

  if (!title) throw new Error("Notification title is required.");
  if (!message) throw new Error("Notification message is required.");
  if (title.length > 120) throw new Error("Notification title is too long.");
  if (message.length > 1000) throw new Error("Notification message is too long.");

  const rows = (await listDocuments(env, "parentNotificationTokens"))
    .filter(item => item.active !== false && item.token);

  if (!rows.length) {
    return {
      sent: 0,
      failed: 0,
      invalid: 0,
      total: 0,
      message: "No parent notification devices are registered yet."
    };
  }

  const results = [];
  const chunkSize = 20;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);

    const chunkResults = await Promise.all(
      chunk.map(async item => {
        try {
          const result = await sendFcmNotification(
            env,
            item.token,
            title,
            message,
            link
          );

          if (result.invalid) {
            await updateDocument(
              env,
              "parentNotificationTokens",
              item.id,
              {
                active: false,
                updatedAt: new Date().toISOString()
              }
            );
          }

          return {
            id: item.id,
            ok: result.ok,
            invalid: Boolean(result.invalid),
            error: result.error || ""
          };
        } catch (error) {
          return {
            id: item.id,
            ok: false,
            invalid: false,
            error: error?.message || "Send failed."
          };
        }
      })
    );

    results.push(...chunkResults);
  }

  const sent = results.filter(x => x.ok).length;
  const invalid = results.filter(x => x.invalid).length;
  const failed = results.filter(x => !x.ok && !x.invalid).length;

  const notificationId =
    Date.now().toString(36).toUpperCase() +
    "-" +
    randomCode(6);

  await setDocument(
    env,
    "parentNotificationHistory",
    notificationId,
    {
      notificationId,
      title,
      message,
      link,
      sent,
      failed,
      invalid,
      total: rows.length,
      sentBy: actor?.loginCode || actor?.staffId || actor?.uid || "",
      createdAt: new Date().toISOString()
    }
  );

  await logAudit(
    env,
    "parent_notification_sent",
    actor,
    "parentNotificationHistory",
    notificationId,
    {
      title,
      sent,
      failed,
      invalid,
      total: rows.length
    }
  );

  return {
    notificationId,
    sent,
    failed,
    invalid,
    total: rows.length,
    message:
      `Notification processed for ${rows.length} registered device` +
      `${rows.length === 1 ? "" : "s"}.`
  };
}

async function handleAction(
  request,
  env,
  body,
  actor
) {

  const action =
    String(
      body.action || ""
    )
      .trim()
      .toLowerCase();

  assertDashboardActionAccess(action, actor);


  /* ----------------------------------------------------------
     PARENT NOTIFICATIONS
  ---------------------------------------------------------- */

  if (action === "notification_summary") {
    if (normalizeRole(actor.role) !== "control") {
      throw new Error("Only Control can view parent notification status.");
    }

    return success({
      notifications: await getParentNotificationSummary(env)
    });
  }

  if (action === "send_parent_notification") {
    if (normalizeRole(actor.role) !== "control") {
      throw new Error("Only Control can send parent notifications.");
    }

    return success(
      await sendParentNotification(env, actor, body)
    );
  }


  /* ----------------------------------------------------------
     DASHBOARD
  ---------------------------------------------------------- */

  if (
    action ===
    "dashboard_summary"
  ) {

    return success({
      summary:
        await dashboardSummary(
          env
        )
    });
  }


  /* ----------------------------------------------------------
     AUDIT
  ---------------------------------------------------------- */

  if (
    action ===
    "list_audit"
  ) {

    return success({
      logs:
        await listAudit(
          env,
          body.search ||
          body.query ||
          ""
        )
    });
  }


  /* ----------------------------------------------------------
     STAFF LIST
  ---------------------------------------------------------- */

  if (
    action === "list" ||
    action === "list_staff" ||
    action === "get_staff"
  ) {

    const role = normalizeRole(actor.role);

    if (role === "teacher" || role === "class_teacher" || role === "other") {
      const ownUid = String(actor.uid || "").trim();
      const own = await getDocument(env, "staff", ownUid);
      if (!own) throw new Error("Your staff profile was not found.");

      return success({
        staff: [
          {
            uid: own.uid || own.id,
            id: own.id,
            loginCode: own.loginCode || own.staffCode || "",
            staffCode: own.staffCode || own.loginCode || "",
            name: own.name || "",
            role: normalizeRole(own.role || ""),
            school: normalizeSchool(own.school),
            active: own.active !== false,
            email: own.email || "",
            homeroom: own.homeroom || own.classTeacherOf || "",
            assignedClasses: cleanArray(own.assignedClasses),
            assignedSubjects: cleanArray(own.assignedSubjects),
            createdAt: own.createdAt || "",
            updatedAt: own.updatedAt || ""
          }
        ]
      });
    }

    return success({
      staff:
        await listStaff(
          env,
          body.school,
          role === "control"
        )
    });
  }


  if (action === "list_public_staff") {
  const rows = await listDocuments(env, "publicStaff");

  return success({
    staff: rows
      .map(item => ({
        id: item.id,
        name: item.name || "",
        position: item.position || "",
        qualification: item.qualification || "",
        subjects: cleanArray(item.subjects),
        category: item.category || "",
        school: item.school || "",
        photoUrl: item.photoUrl || "",
        accountUid: item.accountUid || "",
        active: item.active !== false,
        updatedAt: item.updatedAt || ""
      }))
      .filter(item => item.active !== false)
  });
}

if (action === "save_public_staff") {
  const input = body.staff || {};

  const id =
    String(body.id || "").trim() ||
    "profile-" +
      Date.now() +
      "-" +
      Math.random().toString(36).slice(2, 8);

  const category =
    String(input.category || "")
      .trim()
      .toLowerCase();

  if (
    ![
      "management",
      "college",
      "primary",
      "non_teaching"
    ].includes(category)
  ) {
    throw new Error("Invalid staff content category.");
  }

  const name = String(input.name || "").trim();

  if (!name) {
    throw new Error("Staff name is required.");
  }

  const position =
    String(input.position || "").trim();

  const qualification =
    String(input.qualification || "").trim();

  const subjects =
    Array.isArray(input.subjects)
      ? input.subjects
          .map(x => String(x).trim())
          .filter(Boolean)
      : [];

  if (
    (category === "management" ||
      category === "non_teaching") &&
    !position
  ) {
    throw new Error(
      category === "management"
        ? "Position / Role is required."
        : "Role is required."
    );
  }

  if (
    (category === "management" ||
      category === "college") &&
    !qualification
  ) {
    throw new Error("Qualification is required.");
  }

  if (
    (category === "management" ||
      category === "college") &&
    !subjects.length
  ) {
    throw new Error("Subject is required.");
  }

  const data = {
    name,
    position:
      category === "management" ||
      category === "non_teaching"
        ? position
        : "",
    qualification:
      category === "management" ||
      category === "college"
        ? qualification
        : "",
    subjects:
      category === "management" ||
      category === "college"
        ? subjects
        : [],
    category,
    school:
      category === "college"
        ? "college"
        : category === "primary"
          ? "primary"
          : "both",
    photoUrl:
      String(input.photoUrl || "").trim(),
    accountUid:
      String(input.accountUid || "").trim(),
    active: input.active !== false,
    updatedAt: new Date().toISOString()
  };

  await setDocument(
    env,
    "publicStaff",
    id,
    data
  );

  await logAudit(
    env,
    "public_staff_saved",
    actor,
    "publicStaff",
    id,
    {
      category,
      name
    }
  );

  return success({
    id,
    staff: {
      id,
      ...data
    }
  });
}

if (action === "delete_public_staff") {
  const id =
    String(body.id || "").trim();

  if (!id) {
    throw new Error(
      "Staff profile ID is required."
    );
  }

  await deleteDocument(
    env,
    "publicStaff",
    id
  );

  await logAudit(
    env,
    "public_staff_deleted",
    actor,
    "publicStaff",
    id,
    {}
  );

  return success({ id });
}

  /* ----------------------------------------------------------
     CREATE STAFF
  ---------------------------------------------------------- */

  if (
    action === "create" ||
    action === "create_staff"
  ) {

    const input =
      body.staff ||
      body;

    const result =
      await createStaff(
        env,
        input
      );

    await logStaffHistory(
      env,
      "staff_created",
      actor,
      result
    );

    await logAudit(
      env,
      "staff_created",
      actor,
      "staff",
      result.uid,
      {
        school:
          result.school
      }
    );

    return success(
      {
        result,

        staff:
          result,

        temporaryPassword:
          result.temporaryPassword
      },
      201
    );
  }


  /* ----------------------------------------------------------
     GENERATE STAFF TEMPLATE ROWS
  ---------------------------------------------------------- */

  if (
    action === "generate" ||
    action === "generate_staff"
  ) {

    return success(
      await generateStaff(
        env,
        body
      )
    );
  }


  /* ----------------------------------------------------------
     CREATE GENERATED STAFF
  ---------------------------------------------------------- */

  if (
    action === "bulk_create" ||
    action === "bulk_create_staff" ||
    action === "create_bulk_staff"
  ) {

    const items =
      Array.isArray(
        body.staff
      )
        ? body.staff
        : Array.isArray(
            body.records
          )
          ? body.records
          : [];

    const result =
      await bulkCreate(
        env,
        items
      );

    for (
      const item
      of result.created
    ) {

      await logStaffHistory(
        env,
        "staff_created",
        actor,
        item,
        {
          bulk: true
        }
      );
    }

    if (
      !result.created.length &&
      result.failed.length
    ) {

      return failure(
        "No staff accounts were created.",
        400,
        result
      );
    }

    return success(
      result
    );
  }


  /* ----------------------------------------------------------
     STAFF PROFILE / WEBSITE CONTENT
  ---------------------------------------------------------- */

  if (action === "update_staff_profile") {
    const uid=String(body.uid || body.staffUid || "").trim();
    const result=await updateStaffProfile(env,uid,body);
    await logStaffHistory(env,"staff_profile_updated",actor,result,{websiteContent:true});
    await logAudit(env,"staff_profile_updated",actor,"staff",result.uid||result.id);
    return success({result});
  }


  /* ----------------------------------------------------------
     TEACHER ASSIGNMENTS
  ---------------------------------------------------------- */

  if (
    action === "assign" ||
    action === "assign_teacher" ||
    action ===
      "update_teacher_assignments" ||
    action ===
      "update_staff_assignment" ||
    action ===
      "assign_teacher_classes"
  ) {

    const uid =
      String(
        body.uid ||
        body.staffUid ||
        ""
      ).trim();

    const result =
      await updateAssignments(
        env,
        uid,
        body
      );

    await logStaffHistory(
      env,
      "teacher_assignments_updated",
      actor,
      result,
      {
        assignedClasses:
          result.assignedClasses,

        assignedSubjects:
          result.assignedSubjects,

        homeroom:
          result.homeroom
      }
    );

    await logAudit(
      env,
      "teacher_assignments_updated",
      actor,
      "staff",
      result.uid ||
      result.id
    );

    return success({
      result
    });
  }


  /* ----------------------------------------------------------
     ACTIVATE / DEACTIVATE
  ---------------------------------------------------------- */

  if (
    action === "set_active" ||
    action ===
      "set_staff_active" ||
    action ===
      "update_staff_status"
  ) {

    const uid =
      String(
        body.uid ||
        body.staffUid ||
        ""
      ).trim();

    const result =
      await setStaffActive(
        env,
        uid,
        body.active
      );

    await logStaffHistory(
      env,
      body.active
        ? "staff_activated"
        : "staff_deactivated",
      actor,
      result
    );

    await logAudit(
      env,
      body.active
        ? "staff_activated"
        : "staff_deactivated",
      actor,
      "staff",
      result.uid ||
      result.id
    );

    return success({
      result
    });
  }


  /* ----------------------------------------------------------
     RESET PASSWORD
  ---------------------------------------------------------- */

  if (
    action ===
      "reset_password" ||
    action ===
      "reset_staff_password" ||
    action ===
      "password_reset"
  ) {

    const uid =
      String(
        body.uid ||
        body.staffUid ||
        ""
      ).trim();

    const result =
      await resetStaffPassword(
        env,
        uid
      );

    await logStaffHistory(
      env,
      "password_reset",
      actor,
      result
    );

    await logAudit(
      env,
      "password_reset",
      actor,
      "staff",
      result.uid
    );

    return success({
      ...result
    });
  }


  /* ----------------------------------------------------------
     STAFF HISTORY
  ---------------------------------------------------------- */

  if (
    action ===
      "staff_history" ||
    action ===
      "get_staff_history"
  ) {

    return success({
      history:
        await getStaffHistory(
          env,
          body.query ||
          body.search ||
          ""
        )
    });
  }


  /* ----------------------------------------------------------
     RESET STAFF SETUP
  ---------------------------------------------------------- */

  if (
    action === "reset_college_staff_setup"
  ) {
    return success(await resetCollegeStaffSetup(env, actor));
  }

  if (
    action ===
      "reset_staff_setup" ||
    action ===
      "reset_setup" ||
    action ===
      "staff_setup_reset"
  ) {

    return success(
      await resetStaffSetup(
        env,
        actor
      )
    );
  }


  /* ----------------------------------------------------------
     CLASSES
  ---------------------------------------------------------- */

  if (action === "save_class") {
    return success(
      await saveClass(env, body.class || body)
    );
  }


  if (
    action ===
      "list_classes" ||
    action ===
      "get_classes" ||
    action === "classes"
  ) {

    let classes =
      await listClasses(
        env,
        body.school
      );

    const classRole = normalizeRole(actor.role);

    if (
      classRole === "teacher" ||
      classRole === "class_teacher"
    ) {
      const assigned =
        teacherAssignedClasses(actor)
          .map(x => canonicalClassName(x).trim().toLowerCase());

      classes =
        classes.filter(
          item =>
            assigned.includes(
              canonicalClassName(item.name || "").trim().toLowerCase()
            )
        );
    }

    return success({

      classes,

      placementOptions:
        classPlacementOptions(
          classes
        )
    });
  }


  if (action === "save_class_subject_register" || action === "manage_class_subjects") {
    return success(await saveClassSubjectRegister(env, actor, body));
  }

  if (action === "get_class_subject_register") {
    const className = String(body.className || "").trim();
    const school = normalizeSchool(body.school || actor.school || (/^(JSS|SS)/i.test(className) ? "college" : "primary"));
    const department = String(body.department || "").trim();
    const term = String(body.term || "").trim();
    const session = String(body.session || body.academicSession || "").trim();
    if (!className || !school || !term || !session) throw new Error("School, class, term and session are required.");
    const role = normalizeRole(actor.role);
    if (role !== "control") {
      assertTeacherClassAccess(actor, className);
    }
    const register = await getClassSubjectRegister(env, school, className, department, term, session);
    return success({ register });
  }

  /* ----------------------------------------------------------
     SUBJECTS
  ---------------------------------------------------------- */

  if (
    action ===
      "list_subjects" ||
    action ===
      "get_subjects" ||
    action === "subjects"
  ) {

    const subjectRole =
      normalizeRole(actor.role);

    const school = normalizeSchool(
      body.school || actor.school
    );

    const catalog = subjectsForSchool(school);

    // Class Teachers and Control see the full catalogue. The catalogue
    // is only a convenience list; Class Teachers may also enter a new name.
    // Subject teachers continue to see only their assigned subjects.
    const subjects =
      subjectRole === "teacher"
        ? catalog.filter(item =>
            cleanArray(actor.assignedSubjects)
              .map(x => String(x).trim().toLowerCase())
              .includes(item.name.toLowerCase())
          )
        : catalog;

    return success({
      subjects
    });
  }


  /* ----------------------------------------------------------
     RESULT ENTRY / REVIEW
  ---------------------------------------------------------- */

  if (
    action === "save_subject_results" ||
    action === "save_result_entries"
  ) {
    return success(
      await saveSubjectResults(
        env,
        actor,
        body
      )
    );
  }

  if (action === "get_subject_result_entries") {
    return success(await getSubjectResultEntries(env, actor, body));
  }

  if (
    action === "get_class_teacher_result_review"
  ) {
    return success(
      await getClassTeacherResultReview(
        env,
        actor,
        body
      )
    );
  }

  if (
    action === "finalize_class_result"
  ) {
    return success(
      await finalizeClassResult(
        env,
        actor,
        body
      )
    );
  }


  /* ----------------------------------------------------------
     STUDENT ID CARDS / GATE SCANNING
  ---------------------------------------------------------- */

  if (action === "record_student_scan" || action === "scan_student_id") {
    return success(await recordStudentScan(env, actor, body));
  }

  if (action === "list_student_attendance" || action === "get_student_attendance") {
    return success(await listStudentAttendance(env, body));
  }

  if (action === "get_student_id_card") {
    const id = String(body.studentId || body.id || "").trim();
    const student = await getDocument(env, "students", id);
    if (!student) throw new Error("Student not found.");

    const readerRole = normalizeRole(actor.role);
    if (readerRole === "teacher" || readerRole === "class_teacher") {
      const assigned = teacherAssignedClasses(actor)
        .map(x => canonicalClassName(x).trim().toLowerCase());
      if (!assigned.includes(canonicalClassName(student.className || student.class).trim().toLowerCase())) {
        throw new Error("You are not assigned to this student's class.");
      }
    }

    return success({ student });
  }


  /* ----------------------------------------------------------
     STUDENTS
  ---------------------------------------------------------- */

  if (
    action === "bulk_create_students" ||
    action === "import_students" ||
    action === "bulk_student_import"
  ) {
    if (!["control"].includes(normalizeRole(actor.role))) {
      throw new Error("Only Control can import student profiles.");
    }
    const result = await bulkCreateStudents(env, {
      school: body.school,
      students: body.students || body.records || []
    });
    await logAudit(env, "students_bulk_imported", actor, "student_batch", "", {
      school: normalizeSchool(body.school),
      requested: result.summary.requested,
      created: result.summary.created,
      failed: result.summary.failed
    });
    return success(result);
  }

  if (
    action ===
      "create_student" ||
    action ===
      "add_student"
  ) {

    const actorRole = normalizeRole(actor.role);
    if (!["control", "class_teacher"].includes(actorRole)) {
      throw new Error("Only Control or the assigned Class Teacher can create student profiles.");
    }
    if (actorRole === "class_teacher") {
      const targetSchool = normalizeSchool(body.school || body.student?.school);
      const targetClass = body.className || body.student?.className || body.student?.class || "";
      if (normalizeSchool(actor.school) !== targetSchool || !classTeacherOwnsClass(actor, targetClass)) {
        throw new Error("Class Teachers can only create students in their own Class Teacher Of class.");
      }
    }

    const student =
      await createStudent(
        env,
        {
          ...(body.student ||
            body),
          classTeacherUid:
            actorRole === "class_teacher" ? actor.uid : "",

          school:
            body.school ||
            body.student?.school,

          section:
            body.section ||
            body.student?.section ||
            body.student?.schoolSection
        }
      );

    await logAudit(
      env,
      "student_created",
      actor,
      "student",
      student.studentId,
      {
        school:
          student.school
      }
    );

    return success(
      {
        student
      },
      201
    );
  }


  if (
    action ===
      "list_students" ||
    action ===
      "get_students" ||
    action === "students"
  ) {

    return success({

      students:
        await (async () => {
          const role = normalizeRole(actor.role);

          let students =
            await listStudents(
              env,
              body.search ||
              body.query ||
              "",
              body.school,
              body.className || body.class || ""
            );

          if (role === "teacher" || role === "class_teacher") {
            const assigned =
              cleanArray(actor.assignedClasses)
                .map(x => canonicalClassName(x).trim().toLowerCase());

            students = students.filter(student => assigned.includes(canonicalClassName(student.className || student.class).trim().toLowerCase()));
            if (role === "class_teacher" && (body.className || body.class)) {
              const requestedClass = canonicalClassName(body.className || body.class);
              if (!classTeacherOwnsClass(actor, requestedClass)) {
                throw new Error("You can only view students in your Class Teacher Of class.");
              }
              students = students.filter(student => canonicalClassName(student.className || student.class) === requestedClass);
            }
          }

          return students;
        })()
    });
  }


  if (
    action ===
    "get_student"
  ) {

    const id =
      String(
        body.id ||
        body.studentId ||
        ""
      ).trim();

    const student =
      await getDocument(
        env,
        "students",
        id
      );

    if (!student) {
      throw new Error(
        "Student not found."
      );
    }

    const readerRole = normalizeRole(actor.role);
    if (readerRole === "teacher" || readerRole === "class_teacher") {
      const assigned = teacherAssignedClasses(actor)
        .map(x => canonicalClassName(x).trim().toLowerCase());
      if (!assigned.includes(canonicalClassName(student.className || student.class).trim().toLowerCase())) {
        throw new Error("You are not assigned to this student's class.");
      }
    }

    return success({
      student
    });
  }


  if (action === "save_class_result_settings") {
    return success(await saveClassResultSettings(env, actor, body));
  }

  if (action === "save_student_result_assessment") {
    return success(await saveStudentResultAssessment(env, actor, body));
  }

  if (
    action ===
    "update_student"
  ) {

    const actorRole = normalizeRole(actor.role);
    if (!["control", "class_teacher"].includes(actorRole)) {
      throw new Error("Only Control or the assigned Class Teacher can manage student profiles.");
    }

    const id = String(body.studentId || body.id || "").trim();
    const existing = await getDocument(env, "students", id);
    if (!existing) throw new Error("Student not found.");
    if (actorRole === "class_teacher" && !classTeacherOwnsStudent(actor, existing)) {
      throw new Error("You can only manage students in your own Class Teacher Of class.");
    }
    const updates = body.updates || body.student || {};
    if (actorRole === "class_teacher") {
      const targetClass = updates.className !== undefined ? updates.className : existing.className;
      if (!classTeacherOwnsClass(actor, targetClass)) {
        throw new Error("A Class Teacher cannot move a student outside their own class.");
      }
      if (updates.school !== undefined && normalizeSchool(updates.school) !== normalizeSchool(actor.school)) {
        throw new Error("A Class Teacher cannot move a student to another school section.");
      }
      updates.classTeacherUid = actor.uid;
    }
    return success({student: await updateStudent(env, id, updates)});
  }


  if (
    action ===
    "set_student_active"
  ) {

    if (!["control"].includes(normalizeRole(actor.role))) {
      throw new Error(
        "Only Control can manage student profiles."
      );
    }

    const id =
      String(
        body.studentId ||
        body.uid ||
        body.id ||
        ""
      ).trim();

    return success({

      student:
        await setStudentActive(
          env,
          id,
          body.active
        )
    });
  }


  if (
    action ===
    "reset_result_access_code"
  ) {

    if (!["control"].includes(normalizeRole(actor.role))) {
      throw new Error(
        "Only Control can manage student profiles."
      );
    }

    const id =
      String(
        body.studentId ||
        body.id ||
        ""
      ).trim();

    return success({

      result:
        await resetStudentCode(
          env,
          id
        )
    });
  }


  if (
    action ===
    "delete_student"
  ) {

    if (!["control"].includes(normalizeRole(actor.role))) {
      throw new Error(
        "Only Control can manage student profiles."
      );
    }

    const id =
      String(
        body.studentId ||
        body.id ||
        ""
      ).trim();

    return success(
      await deleteStudent(
        env,
        id
      )
    );
  }


  throw new Error(
    "Unknown dashboard action: " +
    action
  );
}


/* ============================================================
   GALLERY MEDIA UPLOAD (CLOUDINARY)
   Gallery does not use Firebase Storage.
============================================================ */

async function uploadGalleryMedia(request, env) {
  const cloudName = envValue(env, "CLOUDINARY_CLOUD_NAME");
  const uploadPreset = envValue(env, "CLOUDINARY_UPLOAD_PRESET");

  if (!cloudName || !uploadPreset) {
    return failure(
      "Gallery storage is not configured on the Worker. Add CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET.",
      500
    );
  }

  const control = await verifyControl(
    env,
    bearerToken(request)
  );

  if (!control.ok) {
    return failure(control.error, control.status);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return failure("Invalid gallery upload request.", 400);
  }

  const file = form.get("file");
  const albumId = String(form.get("albumId") || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "-");

  if (!(file instanceof File)) {
    return failure("No gallery media file was received.", 400);
  }

  if (!albumId) {
    return failure("Gallery album ID is required.", 400);
  }

  if (file.size > 80 * 1024 * 1024) {
    return failure("File is too large. Maximum 80 MB per gallery file.", 413);
  }

  const type = String(file.type || "").toLowerCase();
  let resourceType = "image";

  if (type.startsWith("video/")) {
    resourceType = "video";
  } else if (!type.startsWith("image/")) {
    return failure("Gallery accepts image and video files only.", 415);
  }

  const endpoint =
    "https://api.cloudinary.com/v1_1/" +
    encodeURIComponent(cloudName) +
    "/" +
    resourceType +
    "/upload";

  const uploadForm = new FormData();
  uploadForm.append("file", file, file.name || "gallery-media");
  uploadForm.append("upload_preset", uploadPreset);
  uploadForm.append("folder", "balad/gallery/" + albumId);

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      body: uploadForm
    });
  } catch (error) {
    console.error("BALAD Cloudinary gallery request failed:", error);
    return failure("Unable to connect to Gallery storage.", 502);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.secure_url) {
    console.error("BALAD Cloudinary gallery upload failed:", data);
    return failure(
      data?.error?.message || "Gallery media upload failed.",
      response.status || 502
    );
  }

  return success({
    url: data.secure_url,
    resourceType,
    publicId: data.public_id || ""
  });
}


function canonicalClassName(value) {
  const raw = String(value || "").trim();
  const s = raw.toUpperCase();
  if (/^JSS\s*[123]$/.test(s)) return s.replace(/^JSS\s*/, "JSS ");
  if (/^SS\s*[123]$/.test(s)) return s.replace(/^SS\s*/, "SS ");
  if (/^NURSERY$/.test(s)) return "Nursery 1";
  if (/^NURSERY\s*1$/.test(s)) return "Nursery 1";
  return raw;
}

function classTeacherOwnsClass(actor, className) {
  if (normalizeRole(actor?.role) !== "class_teacher") return false;
  const home = actor?.homeroom || actor?.classTeacherOf || "";
  return canonicalClassName(home).trim().toLowerCase() ===
    canonicalClassName(className).trim().toLowerCase();
}

function classTeacherOwnsStudent(actor, student) {
  return normalizeRole(actor?.role) === "class_teacher" && classTeacherOwnsClass(actor, student?.className || student?.class);
}

/* ============================================================
   MAIN ROUTER
============================================================ */

async function router(
  request,
  env
) {

  const method =
    request.method.toUpperCase();

  const url =
    new URL(
      request.url
    );


  /* CORS */

  if (
    method === "OPTIONS"
  ) {

    return new Response(
      null,
      {
        status: 204,
        headers: CORS
      }
    );
  }


  /* HEALTH */

  if (
    method === "GET" &&
    (
      url.pathname === "/" ||
      url.pathname === "/health"
    )
  ) {

    return success({

      service:
        "BALAD CONTROL001 BACKEND",

      status:
        "online",

      firebaseProject:
        envValue(
          env,
          "FIREBASE_PROJECT_ID"
        ) ||
        PROJECT_ID,

      timestamp:
        new Date().toISOString()
    });
  }


  /* PUBLIC STUDENT RESULT ACCESS */

  if (
    url.pathname === "/results"
  ) {

    if (method !== "POST") {
      return failure(
        "POST request required.",
        405
      );
    }

    let resultBody;

    try {
      resultBody = await request.json();
    } catch {
      return failure(
        "Invalid JSON body.",
        400
      );
    }

    const resultAction =
      String(
        resultBody.action || ""
      ).trim().toLowerCase();

    if (
      resultAction !==
        "get_student_results_by_access_code"
    ) {
      return failure(
        "Unsupported result action.",
        400
      );
    }

    try {
      return success(
        await getStudentResultsByAccessCode(
          env,
          resultBody.accessCode,
          resultBody.school
        )
      );
    } catch (error) {
      return failure(
        error?.message ||
        "Unable to load result.",
        400
      );
    }
  }


  /* GALLERY MEDIA UPLOAD */

  if (url.pathname === "/staff-gallery-upload") {

    if (method !== "POST") {
      return failure(
        "POST request required.",
        405
      );
    }

    try {
      return await uploadGalleryMedia(
        request,
        env
      );
    }
    catch (error) {
      console.error(
        "BALAD gallery upload route error:",
        error
      );

      return failure(
        error?.message || "Gallery upload failed.",
        500
      );
    }
  }


  /* PUBLIC PARENT NOTIFICATION REGISTRATION */

  if (url.pathname === "/notifications/register") {
    if (method !== "POST") {
      return failure("POST request required.", 405);
    }

    let registrationBody;
    try {
      registrationBody = await request.json();
    } catch {
      return failure("Invalid JSON body.", 400);
    }

    try {
      return success(
        await registerParentNotificationToken(
          env,
          registrationBody,
          request
        )
      );
    } catch (error) {
      return failure(
        error?.message || "Unable to register notification device.",
        400
      );
    }
  }


  /* STAFF / CONTROL DASHBOARD API */

  if (
    url.pathname !==
    "/staff-admin"
  ) {

    return failure(
      "Not found.",
      404
    );
  }


  if (
    method !== "POST"
  ) {

    return failure(
      "POST request required.",
      405
    );
  }


  /* REQUIRED FIREBASE SETTINGS */

  if (
    !envValue(
      env,
      "FIREBASE_API_KEY"
    )
  ) {

    return failure(
      "FIREBASE_API_KEY is missing.",
      500
    );
  }

  if (
    !envValue(
      env,
      "FIREBASE_PROJECT_ID"
    )
  ) {

    return failure(
      "FIREBASE_PROJECT_ID is missing.",
      500
    );
  }

  if (
    envValue(
      env,
      "FIREBASE_PROJECT_ID"
    ) !== PROJECT_ID
  ) {

    return failure(
      "Worker is configured for the wrong Firebase project.",
      500,
      {
        expectedProject:
          PROJECT_ID
      }
    );
  }


  /* BODY */

  let body;

  try {

    body =
      await request.json();

  }

  catch {

    return failure(
      "Invalid JSON body.",
      400
    );
  }


  /* STAFF / MANAGEMENT / CONTROL AUTH */

  const idToken =
    bearerToken(
      request
    );

  const access =
    await verifyDashboardAccess(
      env,
      idToken
    );

  if (!access.ok) {

    return failure(
      access.error,
      access.status
    );
  }


  /* ACTION */

  try {

    return await handleAction(
      request,
      env,
      body,
      {
        ...access.profile,
        uid:
          access.uid,
        staffId:
          access.staffId,
        loginCode:
          access.profile?.loginCode ||
          access.staffId
      }
    );

  }

  catch (error) {

    console.error(
      "BALAD Worker operation error:",
      error
    );

    return failure(
      error?.message ||
      "Worker request failed.",
      400
    );
  }
}


/* ============================================================
   CLOUDFLARE ENTRY
============================================================ */

export default {

  async fetch(
    request,
    env
  ) {

    try {

      return await router(
        request,
        env
      );

    }

    catch (error) {

      console.error(
        "BALAD Worker fatal error:",
        error
      );

      return failure(
        error?.message ||
        "Worker fatal error.",
        500
      );
    }
  }
};