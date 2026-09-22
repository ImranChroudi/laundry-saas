import { Skeleton } from "@/components/ui/skeleton";

export default function BranchDetailLoading() {
  return (
    <div className="grid gap-6">
      <div>
        <Skeleton className="h-4 w-32" />
        <div className="mt-3 flex items-center gap-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>

      <div>
        <Skeleton className="h-10 w-full rounded-lg sm:w-96" />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
      </div>
    </div>
  );
}