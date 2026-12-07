import React from 'react'
import Link from '@docusaurus/Link'
import { ChevronRight } from 'lucide-react'

type Props = {
  title: string
  description: string
  icon: React.ReactNode
  doc: { to: string; label: string }
}

export default function UseCaseCard({ title, description, icon, doc }: Props) {
  return (
    <div className="home-card h-full p-7">
      <span className="home-card-icon">{icon}</span>
      <h3 className="home-card-title">{title}</h3>
      <p className="home-card-text">{description}</p>
      <Link to={doc.to} className="home-card-link">
        {doc.label}
        <ChevronRight aria-hidden="true" />
      </Link>
    </div>
  )
}
