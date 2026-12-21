import type { Metadata } from "next";
import { AppFrame } from "@/components/app/AppFrame";
import { Card, Heading, Text, VStack } from "@/components/ui";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "운영자 로그인", robots: { index: false, follow: false } };

export default function LoginPage() {
  return (
    <AppFrame subheading="관제 대시보드">
      <VStack maxWidth={400} paddingBlock={10} className="mx-auto w-full">
        <Card padding={6}>
          <VStack gap={5}>
            <VStack gap={1}>
              <Heading level={1}>관제 대시보드</Heading>
              <Text color="secondary">운영자 비밀번호로 로그인하세요.</Text>
            </VStack>
            <LoginForm />
          </VStack>
        </Card>
      </VStack>
    </AppFrame>
  );
}
