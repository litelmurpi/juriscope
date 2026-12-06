import postgres from "postgres";

async function seedDevUser() {
  const { NODE_ENV, DATABASE_URL, BETTER_AUTH_URL, DEV_SEED_EMAIL, DEV_SEED_PASSWORD, DEV_SEED_ALLOW_REMOTE } = process.env;
  if (NODE_ENV === "production") throw new Error("Seed is disabled in production.");

  const localHosts = ["localhost", "127.0.0.1"];
  const db = URL.parse(DATABASE_URL ?? "");
  if (!db?.hostname || !["postgres:", "postgresql:"].includes(db.protocol)) {
    throw new Error("Seed requires a valid PostgreSQL URL.");
  }
  if (!localHosts.includes(db.hostname) && DEV_SEED_ALLOW_REMOTE !== "1") {
    throw new Error("Remote seeding requires DEV_SEED_ALLOW_REMOTE=1.");
  }
  const auth = URL.parse(BETTER_AUTH_URL ?? "");
  if (!auth || auth.protocol !== "http:" || !localHosts.includes(auth.hostname)) {
    throw new Error("Seed requires a local Better Auth server.");
  }
  if (!DEV_SEED_EMAIL || !DEV_SEED_PASSWORD) {
    throw new Error("Set DEV_SEED_EMAIL and DEV_SEED_PASSWORD before seeding.");
  }

  const response = await fetch(new URL("/api/auth/sign-up/email", auth), {
    method: "POST",
    headers: { "content-type": "application/json", origin: auth.origin },
    body: JSON.stringify({ name: "Pengguna Lokal", email: DEV_SEED_EMAIL, password: DEV_SEED_PASSWORD }),
    redirect: "error",
  }).catch(() => {
    throw new Error("Failed to reach the local Better Auth server.");
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status !== 422 || !["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"].includes(data?.code)) {
      throw new Error(`Better Auth sign-up failed (HTTP ${response.status}).`);
    }
  }

  const sql = postgres(DATABASE_URL);
  try {
    const [user] = await sql`
      UPDATE users SET is_demo = true
      WHERE email = ${DEV_SEED_EMAIL.trim().toLowerCase()} AND role = 'citizen'
      RETURNING id
    `;
    if (!user) throw new Error("Local tester account must have the citizen role.");
  } finally {
    await sql.end();
  }
  console.log("Local tester account is ready.");
}

seedDevUser().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
