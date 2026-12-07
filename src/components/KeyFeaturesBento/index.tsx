import React from 'react'
import Link from '@docusaurus/Link'
import { ChevronRight } from 'lucide-react'
import styles from './styles.module.css'

type Feature = {
  icon: React.ReactNode
  title: string
  description: React.ReactNode
  doc: { to: string; label: string }
}

const spanClass = (idx: number) => (idx === 0 ? styles.lead : idx < 3 ? styles.compact : '')

export default function KeyFeaturesBento({ features }: { features: Feature[] }) {
  return (
    <div className={styles.grid}>
      {features.map((feature, idx) => (
        <div key={feature.title} className={`home-card ${styles.card} ${spanClass(idx)}`}>
          <span className="home-card-icon">{feature.icon}</span>
          <h3 className="home-card-title">{feature.title}</h3>
          <p className="home-card-text">{feature.description}</p>
          <Link to={feature.doc.to} className="home-card-link">
            {feature.doc.label}
            <ChevronRight aria-hidden="true" />
          </Link>
        </div>
      ))}
    </div>
  )
}
