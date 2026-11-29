import { Container } from "@/components/container";

export default function Loading() {
  return (
    <Container className="py-16">
      <p role="status" className="text-muted-foreground">
        Loading…
      </p>
    </Container>
  );
}
