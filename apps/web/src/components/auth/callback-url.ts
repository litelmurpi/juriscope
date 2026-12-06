export const DEFAULT_CALLBACK_URL = "/ruang-kerja";

export function safeCallbackURL(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\/(?![\\/])/.test(value) || /[\\\u0000-\u001f\u007f]/.test(value)) {
    return DEFAULT_CALLBACK_URL;
  }

  return value;
}
