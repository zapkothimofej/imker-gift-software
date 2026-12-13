// A stalled token refresh must not block a previously approved offline session.
export async function sessionToken(getToken: () => Promise<string | null>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      getToken(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Session timeout")), 6000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
