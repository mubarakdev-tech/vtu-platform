import "dotenv/config";

const normalizeOrigin = (value?: string): string | null => {
  if (!value) return null;

  try {
    const parsed = new URL(value.trim());

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
};

const isLocalhostOrigin = (origin: string): boolean => {
  try {
    const hostname = new URL(origin).hostname.toLowerCase();

    return (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]"
    );
  } catch {
    return true;
  }
};

const isProduction = process.env.NODE_ENV === "production";

const developmentOrigins = isProduction
  ? []
  : [
      "http://localhost:3000",
      "http://localhost:3001",
    ];

const configuredFrontendOrigin = normalizeOrigin(
  process.env.FRONTEND_URL
);

const productionFrontendOrigin =
  configuredFrontendOrigin &&
  configuredFrontendOrigin.startsWith("https://") &&
  !isLocalhostOrigin(configuredFrontendOrigin)
    ? configuredFrontendOrigin
    : null;

export const allowedOrigins = [
  ...developmentOrigins,
  "https://abupay.com.ng",
  isProduction
    ? productionFrontendOrigin
    : configuredFrontendOrigin,
].filter((origin): origin is string => Boolean(origin));

export const isTrustedOrigin = (origin: string | undefined): boolean => {
  if (!origin || origin === "null") return false;

  return allowedOrigins.includes(origin);
};
