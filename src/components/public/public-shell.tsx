import { FloatingWhatsapp } from "@/components/public/floating-whatsapp";
import { Footer } from "@/components/public/footer";
import { Header } from "@/components/public/header";
import { catalogEnabled } from "@/lib/catalog-data";
import { getSiteSetting } from "@/lib/content";

export async function PublicShell({ children }: { children: React.ReactNode }) {
  const [settings, catalogVisible] = await Promise.all([getSiteSetting(), catalogEnabled()]);

  return (
    <>
      <Header
        catalogVisible={catalogVisible}
        logoUrl={settings.logoUrl}
        businessName={settings.businessName}
        whatsappNumber={settings.whatsappNumber}
        whatsappMessage={settings.whatsappMessage}
        instagramUrl={settings.instagramUrl}
      />
      {children}
      <Footer
        logoUrl={settings.logoUrl}
        businessName={settings.businessName}
        description={settings.institutionalText}
        whatsappNumber={settings.whatsappNumber}
        whatsappMessage={settings.whatsappMessage}
        instagramUrl={settings.instagramUrl}
      />
      <FloatingWhatsapp
        whatsappNumber={settings.whatsappNumber}
        whatsappMessage={settings.whatsappMessage}
      />
    </>
  );
}
