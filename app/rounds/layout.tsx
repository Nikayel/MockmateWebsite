import { LenisProvider } from "@/components/providers/LenisProvider"

export default function RoundsLayout({ children }: { children: React.ReactNode }) {
  return <LenisProvider>{children}</LenisProvider>
}
