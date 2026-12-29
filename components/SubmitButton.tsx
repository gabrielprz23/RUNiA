"use client";
import { useFormStatus } from "react-dom";

export default function SubmitButton({ children, pending: wait, className }: { children: React.ReactNode; pending: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? wait : children}</button>;
}
