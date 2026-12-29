import type { ReactNode } from "react";

export interface AuthCardProps {
  readonly title: string;
  readonly description?: ReactNode;
  readonly children: ReactNode;
}

/**
 * Centered authentication card matching the ShopSphere light theme.
 * Keeps the card surface, border, radius, and shadow consistent with the
 * existing rounded-3xl marketplace panels.
 */
export default function AuthCard({
  title,
  description,
  children,
}: AuthCardProps) {
  return (
    <section className="mx-auto w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <div className="mt-2 text-sm leading-relaxed text-[#64748B]">
            {description}
          </div>
        ) : null}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}
