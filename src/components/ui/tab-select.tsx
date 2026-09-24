"use client";

import * as React from "react";
import { cn } from "cn";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface TabSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  tabs: Array<{ value: string; label: string }>;
  className?: string;
}

export function TabSelect({ value, onValueChange, tabs, className }: TabSelectProps) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className={cn("w-full min-w-[180px] h-9 text-sm", className)}>
        <SelectValue placeholder="Select..." />
      </SelectTrigger>
      <SelectContent className="w-full min-w-[200px]">
        {tabs.map((tab) => (
          <SelectItem key={tab.value} value={tab.value}>
            {tab.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}