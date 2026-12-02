import { GoogleReviewsCarousel } from "@/components/public/google-reviews-carousel";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/ui/section-title";
import {
  curatedGoogleReviews,
  googleReviewsUrl,
  type GoogleReviewCard,
} from "@/lib/google-review-selection";

type ReviewSetting = {
  isEnabled: boolean;
  sectionTitle: string;
  sectionSubtitle: string;
  googleProfileUrl: string;
  reviewButtonLabel: string;
};

type Review = Omit<GoogleReviewCard, "authorPhotoUrl" | "reviewUrl"> & {
  authorPhotoUrl: string | null;
  reviewUrl: string | null;
};

const googleLink = /^https:\/\/(?:www\.google\.com\/(?:maps[/?]|search\?)|maps\.google\.com\/|maps\.app\.goo\.gl\/|share\.google\/|g\.page\/)/i;
const googleAvatar = /^https:\/\/(?:[a-z0-9-]+\.)+googleusercontent\.com\//i;
const originalProfileUrl = "https://share.google/2NRGZNwWO9DOtiIIt";

export function GoogleReviewsSection({
  setting,
  reviews,
}: {
  setting: ReviewSetting;
  reviews: Review[];
}) {
  if (!setting.isEnabled) return null;

  const completeReviews = reviews.filter(
    (review): review is GoogleReviewCard =>
      review.rating === 5 &&
      Boolean(review.authorName.trim() && review.text.trim()) &&
      Boolean(review.authorPhotoUrl && googleAvatar.test(review.authorPhotoUrl)) &&
      Boolean(review.reviewUrl && googleLink.test(review.reviewUrl)),
  );
  const uniqueReviews = [...new Map(completeReviews.map((review) => [review.reviewUrl, review])).values()];
  const visibleReviews =
    uniqueReviews.length >= curatedGoogleReviews.length
      ? uniqueReviews.slice(0, curatedGoogleReviews.length)
      : curatedGoogleReviews;
  const hasCustomProfile =
    setting.googleProfileUrl !== originalProfileUrl && googleLink.test(setting.googleProfileUrl);

  return (
    <section id="avaliacoes" className="scroll-mt-20 overflow-clip bg-brand-dark py-14 text-white sm:py-20">
      <Container>
        <div className="flex flex-col items-start gap-5 lg:flex-row lg:items-center lg:justify-between">
          <SectionTitle
            tone="inverse"
            title={setting.sectionTitle === "Avaliações Google" ? "Avaliações no Google" : setting.sectionTitle}
            text={setting.sectionSubtitle}
          />
          <Button
            href={hasCustomProfile ? setting.googleProfileUrl : googleReviewsUrl}
            variant="secondary"
            target="_blank"
            className="h-auto min-h-12 shrink-0 border-white/30 bg-transparent py-2 text-white hover:border-brand hover:bg-white/8 hover:text-white"
          >
            {hasCustomProfile ? setting.reviewButtonLabel : "Ver todas as avaliações no Google"}
          </Button>
        </div>
        <GoogleReviewsCarousel reviews={visibleReviews} />
      </Container>
    </section>
  );
}
