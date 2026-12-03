import React from 'react'
import styles from './styles.module.css'

type Feature = {
  icon: React.ReactNode
  title: string
  description: React.ReactNode
}

const BIG = new Set([0, 4, 8])

export default function KeyFeaturesBento({ features }: { features: Feature[] }) {
  return (
    <div className={styles.grid}>
      {features.map((feature, idx) => (
        <div key={feature.title} className={`home-card ${styles.card} ${BIG.has(idx) ? styles.big : ''}`}>
          <span className="home-card-icon">{feature.icon}</span>
          <h3 className="home-card-title">{feature.title}</h3>
          <p className={`home-card-text ${styles.description}`}>{feature.description}</p>
        </div>
      ))}
    </div>
  )
}
