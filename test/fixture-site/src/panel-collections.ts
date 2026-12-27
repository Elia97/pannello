import { reference } from 'astro:content'
import { definePanelCollections } from '@elia97/pannello'
import { z } from 'astro/zod'

import Post from './components/post.astro'
import Story from './components/story.astro'
import { storySchema } from './story-schema'

export const collections = definePanelCollections({
  services: {
    title: 'Services',
    folder: 'src/content/services',
    format: 'yaml',
    schema: z.strictObject({
      title: z.string().min(1).meta({ label: 'Title' }),
      summary: z.string().meta({ label: 'Summary', widget: 'textarea' }).optional(),
      order: z.number().int().min(0).meta({ label: 'Order' }).optional(),
      website: z
        .url({ protocol: /^https?$/ })
        .meta({ label: 'Website' })
        .optional(),
    }),
  },
  posts: {
    title: 'Posts',
    folder: 'src/content/posts',
    component: Post,
    format: 'markdown',
    schema: z.strictObject({
      title: z.string().min(1).meta({ label: 'Title' }),
      pubDate: z.coerce.date().meta({ label: 'Published on' }),
      draft: z.boolean().default(false).meta({ label: 'Draft' }),
      comments: z.boolean().default(true).meta({ label: 'Comments' }),
      tags: z
        .array(z.enum(['guide', 'news']))
        .meta({ label: 'Tags', options: { news: 'News item' } })
        .optional(),
      service: reference('services').meta({ label: 'Service' }).optional(),
      place: reference('places').meta({ label: 'Place' }).optional(),
    }),
  },
  stories: {
    title: 'Stories',
    folder: 'src/content/stories',
    component: Story,
    format: 'yaml',
    singleFile: true,
    schema: storySchema,
  },
  places: {
    title: 'Places',
    folder: 'src/content/places',
    format: 'yaml',
    singleFile: true,
    schema: z.strictObject({
      title: z.strictObject({ it: z.string().min(1), en: z.string().min(1) }).meta({ label: 'Title' }),
      service: reference('services').meta({ label: 'Service' }).optional(),
      partner: reference('partners').meta({ label: 'Partner' }).optional(),
    }),
  },
  partners: {
    title: 'Partners',
    folder: 'src/content/partners',
    format: 'yaml',
    singleFile: true,
    titleField: 'name',
    schema: z.strictObject({ name: z.string().min(1).meta({ label: 'Name' }) }),
  },
  offers: {
    title: 'Offers',
    folder: 'src/content/offers',
    format: 'yaml',
    schema: z.strictObject({
      title: z.string().min(1).meta({ label: 'Title' }),
      service: reference('services').meta({ label: 'Service' }),
      extras: z.array(reference('services')).max(2).meta({ label: 'Extras' }).default([]),
    }),
  },
})
