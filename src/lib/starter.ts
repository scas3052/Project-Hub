export function titleFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function starterReadme(slug: string): string {
  return `# ${titleFromSlug(slug)}

One or two lines on what this project is.

## Overview

What problem it solves and who it is for.

## Features

- First feature
- Second feature

## Tech stack

- Language and framework
- Tools and services

## How to run

\`\`\`bash
# install and run steps
\`\`\`

## Files

The attached files are listed above. You can link to one by its name, for example [slides](slides.pptx).
`;
}
