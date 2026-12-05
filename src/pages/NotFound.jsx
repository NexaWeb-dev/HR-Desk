import { Link } from 'react-router-dom';
import { EmptyState, Button } from '../components/common/ui.jsx';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return <EmptyState icon={Compass} title="Page not found" description="That page doesn't exist." action={<Link to="/"><Button variant="secondary">Back to dashboard</Button></Link>} />;
}
