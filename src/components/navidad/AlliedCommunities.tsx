import { asset } from "@/lib/asset"
import { CometCard } from "@/components/ui/comet-card"

const COMMUNITIES = [
  {
    id: "aws-sbg-unam",
    name: "AWS SBG UNAM",
    url: "https://www.instagram.com/aws.unam",
    logo: "/awsSBGUNAM.png",
    background: "#181828",
  },
  {
    id: "calmecac",
    name: "Calmecac",
    url: "https://www.instagram.com/calmecac_oficial",
    logo: "/calmecac.png",
    background: "#1c1408",
  },
  {
    id: "ciencia-para-todas",
    name: "Ciencia para todas",
    url: "https://www.instagram.com/ciencia.paratodas?avpt=MTQ4bGh4dzJ2endpYg==",
    logo: "/cienciaparatodas.png",
    background: "#fe65c2",
  },
  {
    id: "devbarrio",
    name: "DevBarrio",
    url: "https://www.instagram.com/devbarrio",
    logo: "/devbarrio.png",
    background: "#07060c",
  },
  {
    id: "sudo",
    name: "Sudo",
    url: "https://www.instagram.com/sudo_fciencias",
    logo: "/sudo.svg",
    background: "#2a1408",
  },
  {
    id: "panteras-dev",
    name: "Panteras Dev",
    url: "https://www.instagram.com/panteras.dev",
    logo: "/panterasdev.png",
    background: "#ffffff",
  },
  {
    id: "chidas-tech",
    name: "Chidas Tech",
    url: "https://www.instagram.com/chidastech",
    logo: "/chidastech.png",
    background: "#ffffff",
  },
  {
    id: "tech-sisters",
    name: "Tech Sisters",
    url: "https://www.instagram.com/techsisterss",
    logo: "/techsisters.png",
    background: "#000000",
  },
  {
    id: "guayaba-devs",
    name: "Guayaba Devs",
    url: "https://linktr.ee/guayabadevs",
    logo: "/guayabadevs.png",
    background: "#f7f5e8",
  },
  {
    id: "os-upiita-ipn",
    name: "Open Source UPIITA-IPN",
    url: "https://www.instagram.com/os_upiita_ipn",
    logo: "/os.upiitaipn.png",
    background: "#f0f6ff",
  },
  {
    id: "aws-sbg-unistmo",
    name: "AWS SBG UNISTMO",
    url: "https://www.instagram.com/aws.unistmo",
    logo: "/aws-unistmo.png",
    background: "#181828",
  },
  {
    id: "es-blockchain",
    name: "Es Blockchain",
    url: "https://www.instagram.com/3sblockchain_",
    logo: "/esblockchain.png",
    background: "#ffffff",
  },
  {
    id: "morras-tics",
    name: "Morras TICs",
    url: "https://www.instagram.com/morras_tics",
    logo: "/morrastics.png",
    background: "#ffffff",
  },
  {
    id: "shellaquiles",
    name: "Shellaquiles",
    url: "https://www.instagram.com/shellaquiles",
    logo: "/shelaquiles.png",
    background: "#111216",
  },
  {
    id: "python-cdmx",
    name: "Python CDMX",
    url: "https://www.instagram.com/pythoncdmx",
    logo: "/pythoncdmx.png",
    background: "#000000",
  },
  {
    id: "quetzal-ia",
    name: "Quetzal IA",
    url: "https://www.instagram.com/quetzal.ia",
    logo: "/quetzal-ia.png",
    background: "#ffffff",
  },
  {
    id: "aws-sbg-udem",
    name: "AWS SBG UDEM",
    url: "https://www.instagram.com/aws.sbg.udem",
    logo: "/awsUDEM.png",
    background: "#000000",
  },
  {
    id: "linuxeros-zapopan",
    name: "Linuxeros Zapopan",
    url: "https://www.instagram.com/lnxzpn",
    logo: "/linuxeros-zapopan.png",
    background: "#ffffff",
  },
  {
    id: "techy-events",
    name: "Techy Events Community",
    url: "https://www.instagram.com/techy_events_community",
    logo: "/techy-events.png",
    background: "#f472b6",
  },
  {
    id: "aws-sbg-uam",
    name: "AWS SBG UAM",
    url: "https://www.instagram.com/aws.uam",
    logo: "/aws-uam.png",
    background: "#ffffff",
  },
  {
    id: "las-que-facturan",
    name: "Las que facturan",
    url: "https://www.instagram.com/lasquefacturanoficial",
    logo: "/lasquefacturan.png",
    background: "#d8b4fe",
  },
]

export function AlliedCommunities() {
  return (
    <section className="mx-auto mt-16 max-w-7xl px-4 pb-20 sm:px-6" aria-labelledby="comunidades-aliadas">
      <h2 id="comunidades-aliadas" className="text-center text-2xl font-bold tracking-tight md:text-3xl">
        Comunidades Aliadas
      </h2>
      <div className="mx-auto mt-8 flex max-w-7xl flex-wrap justify-center gap-6">
        {COMMUNITIES.map(({ id, name, url, logo, background }) => (
          <a
            key={id}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="w-[calc(50%-0.75rem)] sm:w-[calc(33.333%-1rem)] lg:w-[calc(20%-1.2rem)]"
          >
            <CometCard className="w-full h-full">
              <div
                className="flex h-40 items-center justify-center rounded-xl p-6"
                style={{ backgroundColor: background }}
              >
                <img
                  src={asset(logo)}
                  alt={name}
                  className="h-28 w-full cursor-pointer object-contain transition-opacity hover:opacity-80"
                />
              </div>
            </CometCard>
          </a>
        ))}
      </div>
    </section>
  )
}
