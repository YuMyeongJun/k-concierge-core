import type { Metadata } from "next";
import { AppFrame } from "@/components/app/AppFrame";
import { KoreanUi } from "@/components/app/KoreanUi";
import { Button, TopNavItem } from "@/components/ui";
import { signOut } from "../actions";

export const metadata: Metadata = { title: "관제 대시보드", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AppFrame
      homeHref="/admin"
      subheading="관제 대시보드"
      padding={6}
      nav={
        <>
          <TopNavItem label="보드" href="/admin" />
          <TopNavItem label="리스트" href="/admin?view=list" />
          <TopNavItem label="에이전트 설정" href="/admin/agents" />
          <TopNavItem label="리서치 DB" href="/admin/places" />
          <TopNavItem label="홈페이지" href="/" />
        </>
      }
      end={
        <form action={signOut}>
          <Button label="로그아웃" type="submit" variant="ghost" />
        </form>
      }
    >
      <KoreanUi>{children}</KoreanUi>
    </AppFrame>
  );
}
