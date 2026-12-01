CREATE POLICY "tutorial videos signed-in read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tutorial-videos');