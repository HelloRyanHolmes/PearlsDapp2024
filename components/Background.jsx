import night from "../assets/images/taco-truck-night.webp"
import day from "../assets/images/taco-truck-day-inside.webp"
import phoneNight from "../assets/images/taco-truck-night-mobile.webp"
import phoneDay from "../assets/images/taco-truck-day-inside-mobile.webp"

export default function Background({ connected = false }) {
  return <picture className="pointer-events-none fixed inset-0 block overflow-hidden" aria-hidden="true">
    <source media="(max-width: 639px)" srcSet={connected ? phoneDay.src : phoneNight.src} />
    <img fetchPriority="high" alt="" src={connected ? day.src : night.src}
      className="w-full h-full object-cover" />
  </picture>
}
