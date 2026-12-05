"use client";

import { Eye, EyeOff, Gavel } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { GlassInputWrapper, SignInPage, type Testimonial } from "@/components/ui/sign-in";
import { signIn, signInDemo, signUp } from "@/lib/auth-client";
import { DEFAULT_CALLBACK_URL } from "./callback-url";

type Action = "email" | "google" | "demo";
type AuthError = { code?: string; message?: string; status?: number };
type AuthResult = { data?: unknown; error: AuthError | null };

const HERO_IMAGE_SRC = "/media/perpustakaan-jakarta.webp";

const TESTIMONIALS: Testimonial[] = [
  {
    avatarSrc: "/media/avatars/rina-kartika.webp",
    name: "Rina Kartika",
    handle: "@rinakartika",
    text: "Sekarang saya bisa langsung melihat pasal mana yang berubah antara versi lama dan baru tanpa membaca ratusan halaman.",
  },
  {
    avatarSrc: "/media/avatars/bima-pratama.webp",
    name: "Bima Pratama",
    handle: "@bimapratama",
    text: "Perubahan kata seperti \"wajib\" menjadi \"dapat\" langsung terlihat, jadi kami tahu aturan mana yang berdampak.",
  },
  {
    avatarSrc: "/media/avatars/hendra-wijaya.webp",
    name: "Hendra Wijaya",
    handle: "@hendrawijaya",
    text: "Saya bisa memahami dampak aturannya buat usaha kecil lalu mengirim surat masukan yang lebih terarah.",
  },
];

const PASSWORD_RULE = "Kata sandi harus terdiri dari 8 sampai 128 karakter.";

function formatAuthError(error: AuthError, action: Action, register: boolean): string {
  if (error.status === 429) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (action === "demo") return "Akses cepat Juri belum bisa dibuka saat ini. Coba lagi nanti.";
  if (error.status === 503) return "Layanan autentikasi belum tersedia saat ini. Coba lagi nanti.";
  if (action === "google") {
    const msg = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
    if (error.status === 400 || error.status === 404 || msg.includes("provider")) {
      return "Masuk dengan Google belum dikonfigurasi. Gunakan email atau masuk cepat sebagai Juri.";
    }
    return "Gagal masuk dengan Google. Coba lagi atau gunakan email.";
  }

  const reason = error.code ?? error.message;
  switch (reason) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "Invalid email or password":
      return "Email atau kata sandi salah.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
    case "User already exists. Use another email.":
      return "Email sudah terdaftar. Masuk atau gunakan email lain.";
    case "INVALID_EMAIL":
      return "Masukkan alamat email yang valid.";
    case "PASSWORD_TOO_SHORT":
    case "PASSWORD_TOO_LONG":
      return PASSWORD_RULE;
    default:
      return register ? "Pendaftaran gagal. Coba lagi." : "Gagal masuk. Coba lagi.";
  }
}

export function AuthForm({ mode, callbackURL }: {
  mode: "login" | "register";
  callbackURL: string;
}) {
  const router = useRouter();
  const register = mode === "register";
  const [error, setError] = useState("");
  const [confirmInvalid, setConfirmInvalid] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const submitting = useRef(false);

  const otherPage = register ? "/masuk" : "/daftar";
  const otherHref = callbackURL === DEFAULT_CALLBACK_URL
    ? otherPage
    : `${otherPage}?${new URLSearchParams({ callbackURL })}`;

  async function run(action: Action, request: () => Promise<AuthResult>) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(action);
    setError("");

    try {
      const { data, error: authError } = await request();
      if (!authError) {
        if (data && typeof data === "object" && "redirect" in data && data.redirect) return;
        window.location.assign(callbackURL);
        return;
      }
      setError(formatAuthError(authError, action, register));
    } catch {
      setError("Permintaan gagal. Periksa koneksi lalu coba lagi.");
    }

    submitting.current = false;
    setPending(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get("name") ?? "").trim();
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    const confirmPassword = String(fields.get("confirmPassword") ?? "");
    const rememberMe = fields.get("rememberMe") === "on";
    const emailInput = form.elements.namedItem("email") as HTMLInputElement | null;

    if (register && (name.length < 2 || name.length > 80)) {
      setConfirmInvalid(false);
      setError("Nama harus terdiri dari 2 sampai 80 karakter.");
      (form.elements.namedItem("name") as HTMLInputElement | null)?.focus();
      return;
    }
    if (!email || emailInput?.validity.typeMismatch) {
      setConfirmInvalid(false);
      setError("Masukkan alamat email yang valid.");
      emailInput?.focus();
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setConfirmInvalid(false);
      setError(PASSWORD_RULE);
      (form.elements.namedItem("password") as HTMLInputElement | null)?.focus();
      return;
    }
    if (register && password !== confirmPassword) {
      setConfirmInvalid(true);
      setError("Kata sandi tidak sama");
      (form.elements.namedItem("confirmPassword") as HTMLInputElement | null)?.focus();
      return;
    }
    setConfirmInvalid(false);

    void run("email", () =>
      register
        ? signUp.email({ name, email, password, callbackURL })
        : signIn.email({ email, password, rememberMe, callbackURL }),
    );
  }

  return (
    <SignInPage
      title={
        <span className="font-light text-foreground tracking-tighter">
          {register ? "Buat akun" : "Selamat datang"}
        </span>
      }
      description={
        register
          ? "Daftar untuk ikut memberi masukan pada rancangan peraturan"
          : "Akses akun Anda dan lanjutkan perjalanan bersama kami"
      }
      heroImageSrc={HERO_IMAGE_SRC}
      testimonials={TESTIMONIALS}
      onSignIn={handleSubmit}
      onGoogleSignIn={() =>
        void run("google", () => signIn.social({ provider: "google", callbackURL }))
      }
      onResetPassword={() => {}}
      onCreateAccount={() => router.push(otherHref)}
      footerLinkHref={otherHref}
      errorMessage={error}
      disabled={pending !== null}
      showRememberAndReset={!register}
      submitLabel={
        pending === "email"
          ? register
            ? "Sedang mendaftar..."
            : "Sedang masuk..."
          : register
            ? "Daftar"
            : "Masuk"
      }
      googleButtonText={pending === "google" ? "Membuka Google..." : "Lanjut dengan Google"}
      footerPromptText={register ? "Sudah punya akun?" : "Baru di sini?"}
      footerLinkText={register ? "Masuk" : "Buat akun"}
      passwordPlaceholder={register ? "Minimal 8 karakter" : "Masukkan kata sandi Anda"}
      passwordAutoComplete={register ? "new-password" : "current-password"}
      extraFields={
        register ? (
          <div className="animate-element animate-delay-300">
            <label htmlFor="auth-name" className="text-sm font-medium text-muted-foreground">
              Nama
            </label>
            <GlassInputWrapper>
              <input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Masukkan nama lengkap Anda"
                disabled={pending !== null}
                className="w-full bg-transparent text-sm p-4 rounded-2xl focus:outline-none"
              />
            </GlassInputWrapper>
          </div>
        ) : undefined
      }
      afterPasswordFields={
        register ? (
          <div className="animate-element animate-delay-500">
            <label htmlFor="auth-confirm-password" className="text-sm font-medium text-muted-foreground">
              Konfirmasi kata sandi
            </label>
            <GlassInputWrapper>
              <div className="relative">
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Ulangi kata sandi Anda"
                  disabled={pending !== null}
                  aria-invalid={confirmInvalid}
                  onChange={() => {
                    if (confirmInvalid) setConfirmInvalid(false);
                    if (error) setError("");
                  }}
                  className="w-full bg-transparent text-sm p-4 pr-12 rounded-2xl focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"}
                  className="absolute inset-y-0 right-3 flex items-center"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
                  ) : (
                    <Eye className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
                  )}
                </button>
              </div>
            </GlassInputWrapper>
          </div>
        ) : undefined
      }
      belowGoogleSlot={
        <button
          type="button"
          onClick={() => void run("demo", signInDemo)}
          disabled={pending !== null}
          className="animate-element animate-delay-800 w-full flex items-center justify-center gap-3 border border-border rounded-2xl py-4 hover:bg-secondary transition-colors disabled:opacity-60"
        >
          <Gavel className="h-5 w-5" />
          {pending === "demo" ? "Membuka akses juri..." : "Masuk cepat sebagai Juri"}
        </button>
      }
    />
  );
}
