import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  color: string;
}

export default function StatCard({
  title,
  value,
  icon: Icon,
  color,
}: StatCardProps) {
  return (
    <div className="rounded-2xl border bg-white p-4 shadow-sm sm:p-6">

      <div className="flex items-center justify-between gap-3">

        <div>
          <p className="text-sm text-gray-500">
            {title}
          </p>

          <h2 className="mt-2 text-2xl font-bold text-gray-800 sm:text-3xl">
            {value}
          </h2>
        </div>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white sm:h-12 sm:w-12 ${color}`}
        >
          <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
        </div>

      </div>

    </div>
  );
}