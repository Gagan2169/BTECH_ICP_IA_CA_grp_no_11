import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';

export const NotFoundPage = () => (
  <>
    <PageHeader title="Page not found" description="This route is not part of the current build." />
    <Button as={Link} to="/dashboard" className="mt-4">
      Back to dashboard
    </Button>
  </>
);

export default NotFoundPage;
