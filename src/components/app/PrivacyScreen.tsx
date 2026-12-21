import { Button, Heading, Text, VStack } from "@/components/ui";
import type { Locale } from "@/lib/i18n";
import { privacyCopy } from "@/lib/privacy-copy";
import { AppFrame } from "./AppFrame";

/** The privacy notice, shared by the English and Korean routes. */
export function PrivacyScreen({ locale }: { locale: Locale }) {
  const t = privacyCopy[locale];
  const other = locale === "en" ? { href: "/ko/privacy", label: "한국어" } : { href: "/privacy", label: "English" };
  return (
    <AppFrame homeHref={locale === "en" ? "/" : "/ko"} end={<Button label={other.label} variant="ghost" href={other.href} />}>
      <VStack gap={6} maxWidth={720} paddingBlock={6} className="mx-auto w-full">
        <VStack gap={2}>
          <Heading level={1}>{t.title}</Heading>
          <Text color="secondary">{t.updated}</Text>
        </VStack>
        {t.sections.map((section) => (
          <VStack key={section.heading} gap={2}>
            <Heading level={2}>{section.heading}</Heading>
            {section.body.map((paragraph) => (
              <Text key={paragraph} as="p" display="block">
                {paragraph}
              </Text>
            ))}
          </VStack>
        ))}
      </VStack>
    </AppFrame>
  );
}
