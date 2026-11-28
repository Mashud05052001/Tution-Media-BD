import { Link } from 'react-router-dom'
import './NotFound.css'

export default function NotFound() {
  return (
    <main className="nf">
      <div className="nf__card">
        <p className="nf__code">404</p>
        <h1 className="nf__title">This page does not exist</h1>
        <p className="nf__body">
          The link may be out of date, or the tuition you were looking for has been filled.
        </p>
        <div className="nf__actions">
          <Link className="nf__primary" to="/">
            Back to home
          </Link>
          <Link className="nf__secondary" to="/tutor/tuitions">
            Browse tuitions
          </Link>
        </div>
      </div>
    </main>
  )
}
