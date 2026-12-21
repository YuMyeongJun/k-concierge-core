import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Card, EmptyState, Heading, Link, Skeleton, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, VStack } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatKst } from "@/lib/domain";

export const metadata: Metadata = { title: "리서치 DB" };

const TRACK_KO: Record<string, string> = { dining: "식당", "clinic-beauty": "병원·뷰티", "price-compare": "쇼핑", urgent: "긴급", general: "일반", transport: "교통", stay: "숙소" };

export default function PlacesPage() {
  return (
    <Suspense fallback={<Skeleton height={320} />}>
      <Places />
    </Suspense>
  );
}

async function Places() {
  await requireAdmin();
  const places = await db.place.findMany({ orderBy: [{ timesFound: "desc" }, { lastSeenAt: "desc" }], take: 300 });

  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Heading level={1}>리서치 DB</Heading>
        <Text color="secondary">
          리서치 티켓이 끝날 때마다 찾은 업체가 여기에 쌓입니다. 다음 리서치는 같은 분야의 업체를 먼저 넘겨받아 확인과 보완부터 시작합니다. 평점이 높고 리뷰 수가 적은 곳은 덜 알려진 곳을 찾는 고객에게 우선 추천됩니다.
        </Text>
      </VStack>
      {places.length === 0 ? (
        <Card>
          <EmptyState title="아직 쌓인 업체가 없습니다" description="스카우트의 리서치 결과가 기록되면 자동으로 채워집니다." />
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>업체</TableHeaderCell>
              <TableHeaderCell>분야</TableHeaderCell>
              <TableHeaderCell>주소</TableHeaderCell>
              <TableHeaderCell>전화</TableHeaderCell>
              <TableHeaderCell>평점 · 리뷰 수</TableHeaderCell>
              <TableHeaderCell>신뢰도</TableHeaderCell>
              <TableHeaderCell>발견 횟수</TableHeaderCell>
              <TableHeaderCell>마지막 확인</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {places.map((place) => (
              <TableRow key={place.id}>
                <TableCell>
                  <VStack gap={0.5}>
                    {place.url ? (
                      <Link href={place.url} target="_blank" rel="noreferrer">
                        {place.name}
                      </Link>
                    ) : (
                      <Text weight="semibold">{place.name}</Text>
                    )}
                    {place.nameEn && (
                      <Text type="supporting" color="secondary">
                        {place.nameEn}
                      </Text>
                    )}
                  </VStack>
                </TableCell>
                <TableCell>{TRACK_KO[place.track] ?? place.track}</TableCell>
                <TableCell>{place.address ?? "-"}</TableCell>
                <TableCell>{place.phone ?? "-"}</TableCell>
                <TableCell>{place.rating != null || place.reviewCount != null ? `${place.rating ?? "?"} · ${place.reviewCount?.toLocaleString("ko-KR") ?? "?"}` : "-"}</TableCell>
                <TableCell>
                  <Badge variant={place.confidence === "HIGH" ? "success" : place.confidence === "LOW" ? "warning" : "neutral"} label={place.confidence === "HIGH" ? "높음" : place.confidence === "LOW" ? "낮음" : "보통"} />
                </TableCell>
                <TableCell>{place.timesFound}</TableCell>
                <TableCell>{formatKst(place.lastSeenAt, false, "ko")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </VStack>
  );
}
