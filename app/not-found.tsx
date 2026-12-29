import Link from "next/link";

import { PageHero } from "@/components/site/page-hero";

export default function NotFound() {
  return (
    <PageHero title="That page isn't here.">
      <p>
        The address may have changed. Start again from the <Link href="/">home page</Link>, or see{" "}
        <Link href="/support">support</Link>.
      </p>
    </PageHero>
  );
}
