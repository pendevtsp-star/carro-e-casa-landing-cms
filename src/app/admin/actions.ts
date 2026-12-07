"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";

import { signIn, signOut } from "@/auth";
import { requireCapability } from "@/lib/admin-auth";
import { issueAdminPasswordReset, redeemAdminPasswordReset } from "@/lib/admin-password-reset";
import { additionalAdminRoles, adminRoles, operationalRoles } from "@/lib/admin-permissions";
import {
  fetchBusinessProfileReviews,
  findFirstBusinessLocation,
  getGoogleAccessToken,
  starRatingToNumber,
} from "@/lib/google-business";
import {
  buildLoginRateLimitKey,
  clearLoginFailures,
  getClientIp,
  isLoginBlocked,
} from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";
import { StoreError } from "@/lib/store-stock";
import { attachAdminToTeam, teamPath } from "@/lib/store-team";
import { saveImageFromForm } from "@/lib/admin-media";
import {
  emptyToNull,
  formBool,
  formString,
  parseOrder,
  requireSafeAssetTarget,
  requireSafeNavigationTarget,
} from "@/lib/utils";
import { headers } from "next/headers";

type ActionState = {
  ok: boolean;
  message: string;
};

const urlField = z.string().trim().optional();
const shortText = z.string().trim().min(1, "Campo obrigatório.");
const longText = z.string().trim().min(1, "Campo obrigatório.");

function revalidatePublic() {
  revalidatePath("/");
  revalidatePath("/faq");
  revalidatePath("/termos-de-uso");
  revalidatePath("/privacidade");
}

function redirectSaved(pathname: string) {
  redirect(`${pathname}?saved=1`);
}

function redirectAdminError(pathname: string, message: string) {
  redirect(`${pathname}?google_error=${encodeURIComponent(message)}`);
}

export async function loginAction(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const requestHeaders = await headers();
  const parsed = z
    .object({
      email: z.string().email("Informe um e-mail válido.").trim(),
      password: z.string().min(1, "Informe a senha."),
    })
    .safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

  if (!parsed.success) {
    return { ok: false, message: "Revise e-mail e senha." };
  }

  const rateLimitKey = buildLoginRateLimitKey(
    getClientIp(requestHeaders),
    parsed.data.email.toLowerCase(),
  );

  if (isLoginBlocked(rateLimitKey)) {
    return {
      ok: false,
      message: "Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.",
    };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      redirectTo: formString(formData, "destination") === "balcao" ? "/admin/abrir-balcao" : "/admin",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") {
      clearLoginFailures(rateLimitKey);
      throw error;
    }
    return { ok: false, message: "E-mail ou senha inválidos." };
  }

  return { ok: true, message: "" };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/admin/login" });
}

export async function createAdminPasswordResetLink(userId: string) {
  const actor = await requireCapability("manageUsers");
  const id = z.string().min(1).max(64).parse(userId);
  return issueAdminPasswordReset(id, actor.role === "owner");
}

export async function resetAdminPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const message = await redeemAdminPasswordReset(formData.get("token"), formData.get("password"), formData.get("confirmation"));
  return { ok: message === null, message: message ?? "Senha redefinida. Entre com a sua nova senha." };
}

export async function updateSiteSettings(formData: FormData) {
  await requireCapability("manageSite");

  const parsed = z
    .object({
      businessName: shortText,
      slogan: shortText,
      institutionalText: longText,
      whatsappNumber: shortText,
      whatsappMessage: shortText,
      instagramUrl: z.string().url("Informe uma URL válida."),
      address: z.string().trim().optional(),
      openingHours: urlField,
      email: z.string().trim().optional(),
      googleMapsUrl: urlField,
      googleMapsEmbed: urlField,
      logoUrl: shortText,
      alternateLogoUrl: urlField,
      faviconUrl: urlField,
      primaryColor: shortText,
      secondaryColor: shortText,
      backgroundColor: shortText,
    })
    .parse({
      businessName: formData.get("businessName"),
      slogan: formData.get("slogan"),
      institutionalText: formData.get("institutionalText"),
      whatsappNumber: formData.get("whatsappNumber"),
      whatsappMessage: formData.get("whatsappMessage"),
      instagramUrl: formData.get("instagramUrl"),
      address: formData.get("address"),
      openingHours: formData.get("openingHours"),
      email: formData.get("email"),
      googleMapsUrl: formData.get("googleMapsUrl"),
      googleMapsEmbed: formData.get("googleMapsEmbed"),
      logoUrl: formData.get("logoUrl"),
      alternateLogoUrl: formData.get("alternateLogoUrl"),
      faviconUrl: formData.get("faviconUrl"),
      primaryColor: formData.get("primaryColor"),
      secondaryColor: formData.get("secondaryColor"),
      backgroundColor: formData.get("backgroundColor"),
    });

  const normalized = {
    ...parsed,
    logoUrl: requireSafeAssetTarget(parsed.logoUrl, "Logo"),
    alternateLogoUrl: parsed.alternateLogoUrl
      ? requireSafeAssetTarget(parsed.alternateLogoUrl, "Logo alternativa")
      : undefined,
    faviconUrl: parsed.faviconUrl
      ? requireSafeAssetTarget(parsed.faviconUrl, "Favicon")
      : undefined,
    googleMapsUrl: parsed.googleMapsUrl
      ? requireSafeNavigationTarget(parsed.googleMapsUrl, "Link do Google Maps")
      : undefined,
    googleMapsEmbed: parsed.googleMapsEmbed
      ? requireSafeNavigationTarget(parsed.googleMapsEmbed, "Google Maps embed")
      : undefined,
  };

  await prisma.siteSetting.upsert({
    where: { id: "main" },
    update: {
      ...normalized,
      address: normalized.address || null,
      openingHours: normalized.openingHours || null,
      email: normalized.email || null,
      googleMapsUrl: normalized.googleMapsUrl || null,
      googleMapsEmbed: normalized.googleMapsEmbed || null,
      alternateLogoUrl: normalized.alternateLogoUrl || null,
      faviconUrl: normalized.faviconUrl || null,
    },
    create: {
      id: "main",
      ...normalized,
    },
  });

  revalidatePublic();
  redirectSaved("/admin/configuracoes");
}

export async function updateHero(formData: FormData) {
  await requireCapability("manageContent");

  const parsed = z
    .object({
      title: shortText,
      subtitle: longText,
      primaryButtonLabel: shortText,
      primaryButtonUrl: urlField,
      secondaryButtonLabel: shortText,
      secondaryButtonUrl: urlField,
      badgeText: shortText,
      highlightText: shortText,
      imageUrl: shortText,
      imageAlt: shortText,
    })
    .parse({
      title: formData.get("title"),
      subtitle: formData.get("subtitle"),
      primaryButtonLabel: formData.get("primaryButtonLabel"),
      primaryButtonUrl: formData.get("primaryButtonUrl"),
      secondaryButtonLabel: formData.get("secondaryButtonLabel"),
      secondaryButtonUrl: formData.get("secondaryButtonUrl"),
      badgeText: formData.get("badgeText"),
      highlightText: formData.get("highlightText"),
      imageUrl: formData.get("imageUrl"),
      imageAlt: formData.get("imageAlt"),
    });

  const normalized = {
    ...parsed,
    primaryButtonUrl: parsed.primaryButtonUrl
      ? requireSafeNavigationTarget(parsed.primaryButtonUrl, "URL do botao principal")
      : undefined,
    secondaryButtonUrl: parsed.secondaryButtonUrl
      ? requireSafeNavigationTarget(parsed.secondaryButtonUrl, "URL do botao secundario")
      : undefined,
    imageUrl: requireSafeAssetTarget(parsed.imageUrl, "Imagem do hero"),
  };

  await prisma.heroSection.upsert({
    where: { id: "main" },
    update: normalized,
    create: { id: "main", ...normalized },
  });

  revalidatePublic();
  redirectSaved("/admin/home");
}

export async function saveCarouselSlide(formData: FormData) {
  await requireCapability("manageMedia");

  const uploadedImageUrl = await saveImageFromForm(
    formData.get("imageFile"),
    formString(formData, "imageAlt"),
  );

  const data = {
    title: formString(formData, "title"),
    subtitle: formString(formData, "subtitle"),
    imageUrl: requireSafeAssetTarget(
      uploadedImageUrl || formString(formData, "imageUrl"),
      "Imagem do slide",
    ),
    imageAlt: formString(formData, "imageAlt"),
    buttonLabel: emptyToNull(formData.get("buttonLabel")),
    buttonUrl: emptyToNull(formData.get("buttonUrl"))
      ? requireSafeNavigationTarget(String(formData.get("buttonUrl")), "URL do botao do slide")
      : null,
    isActive: formBool(formData, "isActive"),
    order: parseOrder(formData),
  };

  z.object({
    title: shortText,
    subtitle: longText,
    imageUrl: shortText,
    imageAlt: shortText,
  }).parse(data);

  const id = formString(formData, "id");
  if (id) {
    await prisma.carouselSlide.update({ where: { id }, data });
  } else {
    await prisma.carouselSlide.create({ data });
  }

  revalidatePublic();
  redirectSaved("/admin/carrossel");
}

export async function deleteCarouselSlide(formData: FormData) {
  await requireCapability("manageMedia");
  await prisma.carouselSlide.delete({ where: { id: formString(formData, "id") } });
  revalidatePublic();
  redirectSaved("/admin/carrossel");
}

export async function saveBrand(formData: FormData) {
  await requireCapability("manageContent");

  const uploadedLogoUrl = await saveImageFromForm(
    formData.get("logoFile"),
    formString(formData, "name") ? `Logo ${formString(formData, "name")}` : null,
  );

  const data = {
    name: formString(formData, "name"),
    logoUrl: uploadedLogoUrl
      ? requireSafeAssetTarget(uploadedLogoUrl, "Logo da marca")
      : emptyToNull(formData.get("logoUrl"))
        ? requireSafeAssetTarget(String(formData.get("logoUrl")), "Logo da marca")
        : null,
    description: emptyToNull(formData.get("description")),
    officialUrl: emptyToNull(formData.get("officialUrl"))
      ? requireSafeNavigationTarget(String(formData.get("officialUrl")), "Site oficial da marca")
      : null,
    isFeatured: formBool(formData, "isFeatured"),
    order: parseOrder(formData),
  };

  z.object({ name: shortText }).parse(data);

  const id = formString(formData, "id");
  if (id) {
    await prisma.brand.update({ where: { id }, data });
  } else {
    await prisma.brand.create({ data });
  }

  revalidatePublic();
  redirectSaved("/admin/marcas");
}

export async function deleteBrand(formData: FormData) {
  await requireCapability("manageContent");
  await prisma.brand.delete({ where: { id: formString(formData, "id") } });
  revalidatePublic();
  redirectSaved("/admin/marcas");
}

export async function updateGoogleReviewSetting(formData: FormData) {
  await requireCapability("manageContent");

  const parsed = z
    .object({
      sectionTitle: shortText,
      sectionSubtitle: longText,
      ratingAverage: z.coerce.number().min(0).max(5),
      reviewCount: z.coerce.number().int().min(0),
      googleProfileUrl: z.string().url("Informe uma URL válida."),
      reviewButtonLabel: shortText,
    })
    .parse({
      sectionTitle: formData.get("sectionTitle"),
      sectionSubtitle: formData.get("sectionSubtitle"),
      ratingAverage: formData.get("ratingAverage"),
      reviewCount: formData.get("reviewCount"),
      googleProfileUrl: formData.get("googleProfileUrl"),
      reviewButtonLabel: formData.get("reviewButtonLabel"),
    });

  await prisma.googleReviewSetting.upsert({
    where: { id: "main" },
    update: {
      ...parsed,
      isEnabled: formBool(formData, "isEnabled"),
    },
    create: {
      id: "main",
      ...parsed,
      isEnabled: formBool(formData, "isEnabled"),
    },
  });

  revalidatePublic();
  redirectSaved("/admin/avaliacoes");
}

type GooglePlaceReview = {
  name?: string;
  rating?: number;
  text?: { text?: string };
  authorAttribution?: {
    displayName?: string;
    photoUri?: string;
    uri?: string;
  };
};

type GooglePlaceDetailsResponse = {
  rating?: number;
  userRatingCount?: number;
  reviews?: GooglePlaceReview[];
};

type GoogleLegacyPlaceReview = {
  author_name?: string;
  profile_photo_url?: string;
  rating?: number;
  text?: string;
  author_url?: string;
};

type GoogleLegacyPlaceDetailsResponse = {
  status?: string;
  error_message?: string;
  result?: {
    rating?: number;
    user_ratings_total?: number;
    reviews?: GoogleLegacyPlaceReview[];
  };
};

async function syncGoogleReviewsFromPlaces() {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;

  if (!apiKey || !placeId) {
    return false;
  }

  const response = await fetch(`https://places.googleapis.com/v1/places/${placeId}?languageCode=pt-BR`, {
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "rating,userRatingCount,reviews",
    },
    cache: "no-store",
  });

  if (response.ok) {
    const data = (await response.json()) as GooglePlaceDetailsResponse;
    const reviews = (data.reviews ?? [])
      .map((review, index) => ({
        authorName: review.authorAttribution?.displayName || "Cliente Google",
        authorPhotoUrl: review.authorAttribution?.photoUri || null,
        rating: Math.min(5, Math.max(1, Math.round(review.rating || 5))),
        text: review.text?.text?.trim() || "",
        reviewUrl: review.authorAttribution?.uri || null,
        isActive: true,
        order: index + 1,
      }))
      .filter((review) => review.text.length > 0);

    await prisma.$transaction([
      prisma.googleReview.deleteMany({}),
      prisma.googleReviewSetting.upsert({
        where: { id: "main" },
        update: {
          ratingAverage: data.rating || 5,
          reviewCount: data.userRatingCount || reviews.length,
          isEnabled: true,
        },
        create: {
          id: "main",
          ratingAverage: data.rating || 5,
          reviewCount: data.userRatingCount || reviews.length,
          isEnabled: true,
        },
      }),
      prisma.googleIntegration.upsert({
        where: { id: "main" },
        update: { lastSyncedAt: new Date() },
        create: { id: "main", lastSyncedAt: new Date() },
      }),
      ...(reviews.length ? [prisma.googleReview.createMany({ data: reviews })] : []),
    ]);

    return true;
  }

  let newPlacesMessage = `Places API retornou erro ${response.status}.`;
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    if (body.error?.message) {
      newPlacesMessage = `Places API retornou erro ${response.status}: ${body.error.message}`;
    }
  } catch {
    // Keep the generic status message when Google does not return JSON.
  }

  const legacyUrl = new URL("https://maps.googleapis.com/maps/api/place/details/json");
  legacyUrl.searchParams.set("place_id", placeId);
  legacyUrl.searchParams.set("fields", "rating,user_ratings_total,reviews");
  legacyUrl.searchParams.set("language", "pt-BR");
  legacyUrl.searchParams.set("key", apiKey);

  const legacyResponse = await fetch(legacyUrl, { cache: "no-store" });
  if (!legacyResponse.ok) {
    throw new Error(newPlacesMessage);
  }

  const legacyData = (await legacyResponse.json()) as GoogleLegacyPlaceDetailsResponse;
  if (legacyData.status && legacyData.status !== "OK") {
    throw new Error(
      legacyData.error_message
        ? `Places API retornou ${legacyData.status}: ${legacyData.error_message}`
        : newPlacesMessage,
    );
  }

  const data = legacyData.result ?? {};
  const reviews = (data.reviews ?? [])
    .map((review, index) => ({
      authorName: review.author_name || "Cliente Google",
      authorPhotoUrl: review.profile_photo_url || null,
      rating: Math.min(5, Math.max(1, Math.round(review.rating || 5))),
      text: review.text?.trim() || "",
      reviewUrl: review.author_url || null,
      isActive: true,
      order: index + 1,
    }))
    .filter((review) => review.text.length > 0);

  await prisma.$transaction([
    prisma.googleReview.deleteMany({}),
    prisma.googleReviewSetting.upsert({
      where: { id: "main" },
      update: {
        ratingAverage: data.rating || 5,
        reviewCount: data.user_ratings_total || reviews.length,
        isEnabled: true,
      },
      create: {
        id: "main",
        ratingAverage: data.rating || 5,
        reviewCount: data.user_ratings_total || reviews.length,
        isEnabled: true,
      },
    }),
    prisma.googleIntegration.upsert({
      where: { id: "main" },
      update: { lastSyncedAt: new Date() },
      create: { id: "main", lastSyncedAt: new Date() },
    }),
    ...(reviews.length ? [prisma.googleReview.createMany({ data: reviews })] : []),
  ]);

  return true;
}

async function syncGoogleReviewsFromBusinessProfile() {
  let integration = await prisma.googleIntegration.findUnique({ where: { id: "main" } });
  if (!integration?.encryptedRefreshToken) return false;

  if (!integration.accountName || !integration.locationName) {
    const accessToken = await getGoogleAccessToken();
    const { account, location } = await findFirstBusinessLocation(accessToken);
    integration = await prisma.googleIntegration.update({
      where: { id: "main" },
      data: {
        accountName: account.name,
        accountDisplayName: account.accountName || account.name,
        locationName: location.name,
        locationTitle: location.title || location.name,
      },
    });
  }

  if (!integration.accountName || !integration.locationName) return false;

  const data = await fetchBusinessProfileReviews();
  const reviews = (data.reviews ?? [])
    .map((review, index) => ({
      authorName: review.reviewer?.displayName || "Cliente Google",
      authorPhotoUrl: review.reviewer?.profilePhotoUrl || null,
      rating: starRatingToNumber(review.starRating),
      text: review.comment?.trim() || "",
      reviewUrl: null,
      isActive: true,
      order: index + 1,
    }))
    .filter((review) => review.text.length > 0);

  await prisma.$transaction([
    prisma.googleReview.deleteMany({}),
    prisma.googleReviewSetting.upsert({
      where: { id: "main" },
      update: {
        ratingAverage: data.averageRating || 5,
        reviewCount: data.totalReviewCount || reviews.length,
        isEnabled: true,
      },
      create: {
        id: "main",
        ratingAverage: data.averageRating || 5,
        reviewCount: data.totalReviewCount || reviews.length,
        isEnabled: true,
      },
    }),
    prisma.googleIntegration.update({
      where: { id: "main" },
      data: { lastSyncedAt: new Date() },
    }),
    ...(reviews.length ? [prisma.googleReview.createMany({ data: reviews })] : []),
  ]);

  return true;
}

export async function syncGoogleReviews() {
  await requireCapability("manageContent");

  try {
    if (await syncGoogleReviewsFromPlaces()) {
      revalidatePublic();
      redirectSaved("/admin/avaliacoes");
    }

    if (await syncGoogleReviewsFromBusinessProfile()) {
      revalidatePublic();
      redirectSaved("/admin/avaliacoes");
    }

    redirectAdminError("/admin/avaliacoes", "Configure GOOGLE_PLACES_API_KEY e GOOGLE_PLACE_ID no .env da VPS.");
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") {
      throw error;
    }
    redirectAdminError(
      "/admin/avaliacoes",
      error instanceof Error ? error.message : "Não foi possível sincronizar as avaliações do Google.",
    );
  }
}

export async function disconnectGoogleIntegration() {
  await requireCapability("manageContent");
  await prisma.googleIntegration.deleteMany({ where: { id: "main" } });
  revalidatePath("/admin/avaliacoes");
  redirectSaved("/admin/avaliacoes");
}

export async function saveCategory(formData: FormData) {
  await requireCapability("manageContent");

  const data = {
    name: formString(formData, "name"),
    description: formString(formData, "description"),
    iconName: formString(formData, "iconName") || "Sparkles",
    imageUrl: emptyToNull(formData.get("imageUrl"))
      ? requireSafeAssetTarget(String(formData.get("imageUrl")), "Imagem da categoria")
      : null,
    whatsappMessage: emptyToNull(formData.get("whatsappMessage")),
    isActive: formBool(formData, "isActive"),
    order: parseOrder(formData),
  };

  z.object({ name: shortText, description: longText }).parse(data);

  const id = formString(formData, "id");
  if (id) {
    await prisma.category.update({ where: { id }, data });
  } else {
    await prisma.category.create({ data });
  }

  revalidatePublic();
  redirectSaved("/admin/categorias");
}

export async function deleteCategory(formData: FormData) {
  await requireCapability("manageContent");
  await prisma.category.delete({ where: { id: formString(formData, "id") } });
  revalidatePublic();
  redirectSaved("/admin/categorias");
}

export async function saveFaqItem(formData: FormData) {
  await requireCapability("manageContent");

  const data = {
    question: formString(formData, "question"),
    answer: formString(formData, "answer"),
    isActive: formBool(formData, "isActive"),
    order: parseOrder(formData),
  };

  z.object({ question: shortText, answer: longText }).parse(data);

  const id = formString(formData, "id");
  if (id) {
    await prisma.fAQItem.update({ where: { id }, data });
  } else {
    await prisma.fAQItem.create({ data });
  }

  revalidatePublic();
  redirectSaved("/admin/faq");
}

export async function deleteFaqItem(formData: FormData) {
  await requireCapability("manageContent");
  await prisma.fAQItem.delete({ where: { id: formString(formData, "id") } });
  revalidatePublic();
  redirectSaved("/admin/faq");
}

export async function updateLegalPage(formData: FormData) {
  await requireCapability("manageContent");

  const slug = formString(formData, "slug");
  const data = {
    title: formString(formData, "title"),
    content: formString(formData, "content"),
    seoTitle: emptyToNull(formData.get("seoTitle")),
    seoDescription: emptyToNull(formData.get("seoDescription")),
  };

  z.object({ title: shortText, content: longText }).parse(data);

  await prisma.legalPage.upsert({
    where: { slug },
    update: data,
    create: { slug, ...data },
  });

  revalidatePublic();
  redirectSaved("/admin/paginas-legais");
}

export async function updateSeoSetting(formData: FormData) {
  await requireCapability("manageSite");

  const page = formString(formData, "page");
  const data = {
    title: formString(formData, "title"),
    description: formString(formData, "description"),
    keywords: emptyToNull(formData.get("keywords")),
    ogImageUrl: emptyToNull(formData.get("ogImageUrl"))
      ? requireSafeAssetTarget(String(formData.get("ogImageUrl")), "Imagem Open Graph")
      : null,
  };

  z.object({ title: shortText, description: longText }).parse(data);

  await prisma.seoSetting.upsert({
    where: { page },
    update: data,
    create: { page, ...data },
  });

  revalidatePublic();
  redirectSaved("/admin/seo");
}

export async function uploadMedia(formData: FormData) {
  await requireCapability("manageMedia");

  const url = await saveImageFromForm(formData.get("file"), emptyToNull(formData.get("altText")));
  if (!url) {
    throw new Error("Envie uma imagem válida.");
  }

  revalidatePublic();
  redirectSaved("/admin/midia");
}

export async function saveAdminUser(formData: FormData) {
  const actor = await requireCapability("manageUsers");
  const id = formString(formData, "id");
  const password = formString(formData, "password");
  const teamMemberId = formString(formData, "teamMemberId");
  const data = z.object({
    name: shortText.max(120),
    email: z.string().email().max(254),
    role: z.enum(adminRoles),
    extraRoles: z.array(z.enum(operationalRoles)).max(operationalRoles.length),
    institutionalEmail: z.string().email().max(254).nullable(),
    isActive: z.boolean(),
  }).safeParse({
    name: formString(formData, "name"),
    email: formString(formData, "email").toLowerCase(),
    role: formString(formData, "role"),
    extraRoles: formData.getAll("extraRoles"),
    institutionalEmail: emptyToNull(formData.get("institutionalEmail")),
    isActive: formBool(formData, "isActive"),
  });
  const validTeamLink = !id && /^[a-z0-9]{1,64}$/i.test(teamMemberId);
  const fail = (text: string): never => {
    const query = new URLSearchParams({ erro: text, ...(validTeamLink ? { equipe: teamMemberId } : {}) });
    redirect("/admin/usuarios?" + query + (validTeamLink ? "#novo-usuario" : ""));
  };
  if (!data.success) fail("Confira o nome, e-mail e perfil de acesso.");
  if (teamMemberId && !validTeamLink) fail("Selecione uma ficha de equipe válida.");
  const member = { ...data.data!, extraRoles: additionalAdminRoles(data.data!.role, data.data!.extraRoles) };
  if ((!id || password) && (password.length < 12 || Buffer.byteLength(password, "utf8") > 72)) {
    fail("Use uma senha de pelo menos 12 caracteres e até 72 bytes.");
  }
  const current = id ? await prisma.adminUser.findUnique({ where: { id } }) : null;
  if (id && !current) fail("Funcionário não encontrado.");
  if ((current?.role === "owner" || member.role === "owner") && actor.role !== "owner") fail("Apenas um sócio pode gerenciar contas de sócio.");
  if (actor.id === id && (!member.isActive || actor.role !== member.role)) fail("Mantenha seu próprio acesso ativo com o mesmo perfil.");
  const passwordHash = password ? await hash(password, 12) : undefined;
  try {
    if (current) {
      const rolesChanged = member.role !== current.role || JSON.stringify(member.extraRoles) !== JSON.stringify(current.extraRoles);
      const revoke = Boolean(passwordHash || rolesChanged || !member.isActive || member.email !== current.email);
      await prisma.$transaction(async tx => {
        const changed = await tx.adminUser.updateMany({
          where: { id, updatedAt: current.updatedAt },
          data: {
            ...member, passwordHash,
            ...(revoke ? { passwordVersion: { increment: 1 }, passwordResetHash: null, passwordResetUntil: null } : {}),
          },
        });
        if (!changed.count) throw new StoreError("A conta mudou. Confira os dados antes de salvar.");
        if (member.name !== current.name || member.isActive !== current.isActive) {
          await tx.storeTeamMember.updateMany({ where: { userId: id }, data: { name: member.name, active: member.isActive } });
        }
      });
    } else {
      await prisma.$transaction(async tx => {
        const user = await tx.adminUser.create({ data: { ...member, passwordHash: passwordHash! },
          select: { id: true, name: true, isActive: true } });
        await attachAdminToTeam(tx, user, teamMemberId || undefined);
      });
    }
  } catch (error) {
    if (error instanceof StoreError) fail(error.message);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") fail("Já existe uma conta com esse e-mail.");
    throw error;
  }
  revalidatePath(teamPath);
  redirectSaved("/admin/usuarios");
}

export async function deleteAdminUser(formData: FormData) {
  const session = await requireCapability("manageUsers");
  const id = formString(formData, "id");
  const user = await prisma.adminUser.findUnique({ where: { id } });
  if (session.id === id || (user?.role === "owner" && session.role !== "owner")) {
    redirect("/admin/usuarios?erro=" + encodeURIComponent("Esta conta não pode ser excluída por você."));
  }
  if (user) await prisma.adminUser.deleteMany({ where: { id, updatedAt: user.updatedAt } });
  revalidatePath(teamPath);
  redirectSaved("/admin/usuarios");
}
