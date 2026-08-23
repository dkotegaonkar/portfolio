import { About } from "@/components/About";
import { AvatarWidget } from "@/components/avatar/AvatarWidget";
import { Contact, Footer } from "@/components/Contact";
import { Hero } from "@/components/Hero";
import { Work } from "@/components/Work";

export default function Home() {
  return (
    <>
      <Hero />
      <Work />
      <About />
      <Contact />
      <Footer />
      <AvatarWidget />
    </>
  );
}
