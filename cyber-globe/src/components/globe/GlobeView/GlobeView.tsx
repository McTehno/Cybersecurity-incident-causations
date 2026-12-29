import { Globe } from 'lucide-react'
import styles from './GlobeView.module.css'

export default function GlobeView({ period }: { period: string }) {
  return (
    <section className={styles.view} aria-label="Globus">
      <Globe strokeWidth={0.35} aria-hidden="true" />
      <h2>Globalni pregled</h2>
      <p>{period}</p>
    </section>
  )
}
