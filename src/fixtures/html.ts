export const FIXTURE_HTML = `<!doctype html>
<html>
  <head>
    <title>Mama Pima Bakery | Nakuru</title>
    <meta name="description" content="Fresh cakes and bread in Nakuru since 2012." />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "name": "Mama Pima Bakery",
        "telephone": "+254 722 123 456",
        "email": "hello@mamapima.co.ke",
        "sameAs": ["https://www.facebook.com/mamapimabakery", "https://www.instagram.com/mamapimabakery"]
      }
    </script>
  </head>
  <body>
    <h1>Mama Pima Bakery</h1>
    <p>Fresh bread, cakes and pastries in Nakuru. Call us on 0712 345 678 or 020 1234567.</p>
    <p>Email: orders [at] mamapima [dot] co [dot] ke</p>
    <a href="mailto:sales@mamapima.co.ke">Sales</a>
    <a href="tel:+254711000111">Call</a>
    <a href="https://wa.me/254733123456">Chat on WhatsApp</a>
    <a href="https://www.facebook.com/mamapimabakery">Facebook</a>
    <a href="https://www.linkedin.com/company/mamapima">LinkedIn</a>
    <form action="/contact"></form>
    <footer>© 2018 Mama Pima Bakery</footer>
  </body>
</html>`

export const THIN_HTML = `<html><head><title>Old site</title></head><body><p>Welcome</p><footer>&copy; 2019</footer></body></html>`

export const MODERN_HTML = `<html><head>
<title>Modern Clinic</title>
<meta name="description" content="A clinic in Nairobi with online booking.">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head><body>
<a href="https://wa.me/254700000000">WhatsApp</a>
<p>Book online, order prescriptions and pay with M-Pesa till number 123456.</p>
<p>${"We care for patients with modern facilities. ".repeat(12)}</p>
<footer>© ${new Date().getFullYear()} Modern Clinic</footer>
</body></html>`
