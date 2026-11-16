import { APP_NAME } from "@/config/app";

// Placeholder until the app shell lands (SPEC §4, M0 PWA issue).
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-4">
      <h1 className="text-3xl font-semibold tracking-tight">{APP_NAME}</h1>
    </main>
  );
}
