export function safeCallbackURL(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\/(?![\\/])/.test(value) || /[\\\u0000-\u001f\u007f]/.test(value)) {
    return "/";
  }

  return value;
}
