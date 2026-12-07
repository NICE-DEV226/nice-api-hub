import { FaqSection } from "@/components/site/faq-section";
import { Hero } from "@/components/site/hero";
import { HowItWorks } from "@/components/site/how-it-works";
import { NavBar } from "@/components/site/nav-bar";
import { PlatformGrid } from "@/components/site/platform-grid";
import { SiteFooter } from "@/components/site/site-footer";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <NavBar />
      <main>
        <Hero />
        <PlatformGrid />
        <HowItWorks />
        <FaqSection />
      </main>
      <SiteFooter />
    </div>
  );
}
