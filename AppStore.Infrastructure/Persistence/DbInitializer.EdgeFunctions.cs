using AppStore.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppStore.Infrastructure.Persistence;

public static partial class DbInitializer
{
    private static async Task StampSchemaVersionAsync(AppStoreDbContext db)
    {
        if (!db.Database.IsNpgsql()) return;

        var existing = await db.PlatformSettings
            .FirstOrDefaultAsync(s => s.SettingKey == "System.SchemaVersion");

        if (existing is null)
        {
            await db.PlatformSettings.AddAsync(new PlatformSetting
            {
                SettingKey = "System.SchemaVersion",
                SettingValue = SchemaVersionStamp,
                Category = "System",
                Description = "Tracks applied database edge RPC and schema revision for fast startup"
            });
        }
        else if (existing.SettingValue != SchemaVersionStamp)
        {
            existing.SettingValue = SchemaVersionStamp;
            existing.UpdatedAt = DateTime.UtcNow;
        }

        await db.SaveChangesAsync();
    }

    private static async Task EnsureEdgeStorefrontFunctionsAsync(AppStoreDbContext db)
    {
        if (!db.Database.IsNpgsql()) return;

        try
        {
            await db.Database.ExecuteSqlRawAsync("""
                CREATE OR REPLACE FUNCTION public.edge_store_applications(p_auth text, p_query jsonb DEFAULT jsonb_build_object())
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_page integer := GREATEST(1, COALESCE(NULLIF(trim(COALESCE(p_query->>'page', '')), '')::integer, 1));
                    v_page_size integer := LEAST(100, GREATEST(1, COALESCE(NULLIF(trim(COALESCE(p_query->>'pageSize', '')), '')::integer, 12)));
                    v_cat_id integer := NULLIF(trim(COALESCE(p_query->>'categoryId', '')), '')::integer;
                    v_platform text := lower(trim(COALESCE(p_query->>'platform', '')));
                    v_collection text := lower(trim(COALESCE(p_query->>'collection', '')));
                    v_search text := lower(trim(COALESCE(p_query->>'search', '')));
                    v_sort_by text := lower(trim(COALESCE(p_query->>'sortBy', '')));
                    v_sort_order text := lower(trim(COALESCE(p_query->>'sortOrder', 'desc')));
                    v_total integer := 0;
                    v_items jsonb := '[]'::jsonb;
                    v_now timestamptz := now();
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT count(*)
                    INTO v_total
                    FROM public."Applications" a
                    JOIN public."ApplicationCategories" c ON c."Id" = a."CategoryId"
                    WHERE a."Status" = 'Published'
                      AND a."IsActive" = true
                      AND (v_cat_id IS NULL OR a."CategoryId" = v_cat_id)
                      AND (v_platform = '' OR lower(a."SupportedPlatforms") LIKE '%' || v_platform || '%')
                      AND (v_collection <> 'featured' OR a."IsFeatured" = true)
                      AND (v_collection <> 'trending' OR a."IsTrending" = true)
                      AND (v_collection <> 'recommended' OR a."IsRecommended" = true)
                      AND (v_collection <> 'top-rated' OR a."ReviewCount" > 0)
                      AND (
                          v_search = '' OR
                          lower(a."Name") LIKE '%' || v_search || '%' OR
                          lower(a."ShortDescription") LIKE '%' || v_search || '%' OR
                          lower(a."DeveloperName") LIKE '%' || v_search || '%' OR
                          lower(c."Name") LIKE '%' || v_search || '%' OR
                          lower(a."SupportedPlatforms") LIKE '%' || v_search || '%' OR
                          lower(COALESCE(a."ModTag", '')) LIKE '%' || v_search || '%'
                      );

                    SELECT COALESCE(jsonb_agg(row_json ORDER BY rn), '[]'::jsonb)
                    INTO v_items
                    FROM (
                        SELECT
                            row_number() OVER () AS rn,
                            jsonb_build_object(
                                'id', sub."Id",
                                'name', sub."Name",
                                'slug', sub."Slug",
                                'logoUrl', sub."LogoUrl",
                                'bannerUrl', sub."BannerUrl",
                                'shortDescription', sub."ShortDescription",
                                'categoryId', sub."CategoryId",
                                'categoryName', sub."CategoryName",
                                'currentVersion', sub."CurrentVersion",
                                'releaseDate', sub."ReleaseDate",
                                'applicationSize', sub."ApplicationSize",
                                'supportedPlatforms', COALESCE((
                                    SELECT jsonb_agg(trim(p))
                                    FROM unnest(string_to_array(COALESCE(sub."SupportedPlatforms", ''), ',')) AS p
                                    WHERE trim(p) <> ''
                                ), '[]'::jsonb),
                                'developerName', sub."DeveloperName",
                                'publishMethod', sub."PublishMethod",
                                'modTag', sub."ModTag",
                                'status', sub."Status",
                                'isFeatured', sub."IsFeatured",
                                'isTrending', sub."IsTrending",
                                'isRecommended', sub."IsRecommended",
                                'isActive', sub."IsActive",
                                'totalDownloads', sub."TotalDownloads",
                                'averageRating', sub."AverageRating",
                                'reviewCount', sub."ReviewCount",
                                'createdAt', sub."CreatedAt"
                            ) AS row_json
                        FROM (
                            SELECT a.*, c."Name" AS "CategoryName"
                            FROM public."Applications" a
                            JOIN public."ApplicationCategories" c ON c."Id" = a."CategoryId"
                            WHERE a."Status" = 'Published'
                              AND a."IsActive" = true
                              AND (v_cat_id IS NULL OR a."CategoryId" = v_cat_id)
                              AND (v_platform = '' OR lower(a."SupportedPlatforms") LIKE '%' || v_platform || '%')
                              AND (v_collection <> 'featured' OR a."IsFeatured" = true)
                              AND (v_collection <> 'trending' OR a."IsTrending" = true)
                              AND (v_collection <> 'recommended' OR a."IsRecommended" = true)
                              AND (v_collection <> 'top-rated' OR a."ReviewCount" > 0)
                              AND (
                                  v_search = '' OR
                                  lower(a."Name") LIKE '%' || v_search || '%' OR
                                  lower(a."ShortDescription") LIKE '%' || v_search || '%' OR
                                  lower(a."DeveloperName") LIKE '%' || v_search || '%' OR
                                  lower(c."Name") LIKE '%' || v_search || '%' OR
                                  lower(a."SupportedPlatforms") LIKE '%' || v_search || '%' OR
                                  lower(COALESCE(a."ModTag", '')) LIKE '%' || v_search || '%'
                              )
                            ORDER BY
                                (CASE WHEN v_collection = 'top-rated' THEN a."AverageRating" END) DESC NULLS LAST,
                                (CASE WHEN v_collection = 'top-rated' THEN a."TotalDownloads" END) DESC NULLS LAST,
                                (CASE WHEN v_collection = 'most-downloaded' THEN a."TotalDownloads" END) DESC NULLS LAST,
                                (CASE WHEN v_collection = 'recent' THEN a."ReleaseDate" END) DESC NULLS LAST,
                                (CASE WHEN v_collection = 'recent' THEN a."CreatedAt" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'downloads' AND v_sort_order = 'asc' THEN a."TotalDownloads" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'downloads' AND v_sort_order <> 'asc' THEN a."TotalDownloads" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'rating' AND v_sort_order = 'asc' THEN a."AverageRating" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'rating' AND v_sort_order <> 'asc' THEN a."AverageRating" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'name' AND v_sort_order = 'asc' THEN a."Name" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'name' AND v_sort_order <> 'asc' THEN a."Name" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'release' AND v_sort_order = 'asc' THEN a."ReleaseDate" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'release' AND v_sort_order <> 'asc' THEN a."ReleaseDate" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'created' AND v_sort_order = 'asc' THEN a."CreatedAt" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by = 'created' AND v_sort_order <> 'asc' THEN a."CreatedAt" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by NOT IN ('downloads','rating','name','release','created') AND v_sort_order = 'asc' THEN a."CreatedAt" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by NOT IN ('downloads','rating','name','release','created') AND v_sort_order <> 'asc' THEN a."IsSampleData" END) ASC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by NOT IN ('downloads','rating','name','release','created') AND v_sort_order <> 'asc' THEN a."IsFeatured" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by NOT IN ('downloads','rating','name','release','created') AND v_sort_order <> 'asc' THEN a."CreatedAt" END) DESC NULLS LAST,
                                (CASE WHEN v_collection IN ('', 'featured', 'trending', 'recommended') AND v_sort_by NOT IN ('downloads','rating','name','release','created') AND v_sort_order <> 'asc' THEN a."TotalDownloads" END) DESC NULLS LAST,
                                a."Id" DESC
                            OFFSET (v_page - 1) * v_page_size
                            LIMIT v_page_size
                        ) sub
                    ) ordered;

                    RETURN jsonb_build_object(
                        'success', true,
                        'message', 'Success',
                        'data', v_items,
                        'pagination', jsonb_build_object(
                            'page', v_page,
                            'pageSize', v_page_size,
                            'totalCount', v_total,
                            'totalPages', ceil(v_total::numeric / v_page_size)::integer
                        ),
                        'errors', NULL,
                        'timestamp', v_now
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_application_detail(p_auth text, p_id integer)
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_app record;
                    v_shots jsonb := '[]'::jsonb;
                    v_versions jsonb := '[]'::jsonb;
                    v_file jsonb := NULL;
                    v_related jsonb := '[]'::jsonb;
                    v_now timestamptz := now();
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT a.*, c."Name" AS "CategoryName"
                    INTO v_app
                    FROM public."Applications" a
                    JOIN public."ApplicationCategories" c ON c."Id" = a."CategoryId"
                    WHERE a."Id" = p_id
                      AND a."Status" = 'Published'
                      AND a."IsActive" = true
                    LIMIT 1;

                    IF v_app."Id" IS NULL THEN
                        RETURN jsonb_build_object('found', false);
                    END IF;

                    SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'id', s."Id",
                        'imageUrl', s."ImageUrl",
                        'caption', s."Caption",
                        'displayOrder', s."DisplayOrder"
                    ) ORDER BY s."DisplayOrder" ASC), '[]'::jsonb)
                    INTO v_shots
                    FROM public."ApplicationScreenshots" s
                    WHERE s."ApplicationId" = p_id;

                    SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'id', v."Id",
                        'versionNumber', v."VersionNumber",
                        'releaseNotes', v."ReleaseNotes",
                        'releaseDate', v."ReleaseDate",
                        'applicationSize', v."ApplicationSize",
                        'externalDownloadUrl', v."ExternalDownloadUrl",
                        'fileName', f."OriginalFileName",
                        'sha256Hash', f."Sha256Hash",
                        'isCurrent', v."IsCurrent"
                    ) ORDER BY v."ReleaseDate" DESC), '[]'::jsonb)
                    INTO v_versions
                    FROM public."ApplicationVersions" v
                    LEFT JOIN public."ApplicationFiles" f ON f."Id" = v."ApplicationFileId"
                    WHERE v."ApplicationId" = p_id;

                    SELECT jsonb_build_object(
                        'id', f."Id",
                        'originalFileName', f."OriginalFileName",
                        'contentType', f."ContentType",
                        'fileExtension', f."FileExtension",
                        'fileSizeBytes', f."FileSizeBytes",
                        'sha256Hash', f."Sha256Hash",
                        'createdAt', f."CreatedAt"
                    )
                    INTO v_file
                    FROM public."ApplicationFiles" f
                    WHERE f."ApplicationId" = p_id
                    ORDER BY f."CreatedAt" DESC
                    LIMIT 1;

                    SELECT COALESCE(jsonb_agg(rel_json ORDER BY rn), '[]'::jsonb)
                    INTO v_related
                    FROM (
                        SELECT
                            row_number() OVER (ORDER BY r."TotalDownloads" DESC) AS rn,
                            jsonb_build_object(
                                'id', r."Id",
                                'name', r."Name",
                                'slug', r."Slug",
                                'logoUrl', r."LogoUrl",
                                'bannerUrl', r."BannerUrl",
                                'shortDescription', r."ShortDescription",
                                'categoryId', r."CategoryId",
                                'categoryName', rc."Name",
                                'currentVersion', r."CurrentVersion",
                                'releaseDate', r."ReleaseDate",
                                'applicationSize', r."ApplicationSize",
                                'supportedPlatforms', COALESCE((
                                    SELECT jsonb_agg(trim(p))
                                    FROM unnest(string_to_array(COALESCE(r."SupportedPlatforms", ''), ',')) AS p
                                    WHERE trim(p) <> ''
                                ), '[]'::jsonb),
                                'developerName', r."DeveloperName",
                                'publishMethod', r."PublishMethod",
                                'modTag', r."ModTag",
                                'status', r."Status",
                                'isFeatured', r."IsFeatured",
                                'isTrending', r."IsTrending",
                                'isRecommended', r."IsRecommended",
                                'isActive', r."IsActive",
                                'totalDownloads', r."TotalDownloads",
                                'averageRating', r."AverageRating",
                                'reviewCount', r."ReviewCount",
                                'createdAt', r."CreatedAt"
                            ) AS rel_json
                        FROM public."Applications" r
                        JOIN public."ApplicationCategories" rc ON rc."Id" = r."CategoryId"
                        WHERE r."Id" <> p_id
                          AND r."CategoryId" = v_app."CategoryId"
                          AND r."Status" = 'Published'
                          AND r."IsActive" = true
                        ORDER BY r."TotalDownloads" DESC
                        LIMIT 4
                    ) t;

                    RETURN jsonb_build_object(
                        'found', true,
                        'body', jsonb_build_object(
                            'success', true,
                            'message', 'Success',
                            'data', jsonb_build_object(
                                'id', v_app."Id",
                                'name', v_app."Name",
                                'slug', v_app."Slug",
                                'logoUrl', v_app."LogoUrl",
                                'bannerUrl', v_app."BannerUrl",
                                'shortDescription', v_app."ShortDescription",
                                'fullDescription', v_app."FullDescription",
                                'categoryId', v_app."CategoryId",
                                'categoryName', v_app."CategoryName",
                                'currentVersion', v_app."CurrentVersion",
                                'releaseDate', v_app."ReleaseDate",
                                'applicationSize', v_app."ApplicationSize",
                                'sizeBytes', v_app."SizeBytes",
                                'minimumRequirements', v_app."MinimumRequirements",
                                'supportedPlatforms', COALESCE((
                                    SELECT jsonb_agg(trim(p))
                                    FROM unnest(string_to_array(COALESCE(v_app."SupportedPlatforms", ''), ',')) AS p
                                    WHERE trim(p) <> ''
                                ), '[]'::jsonb),
                                'developerName', v_app."DeveloperName",
                                'applicationWebsite', v_app."ApplicationWebsite",
                                'privacyPolicyUrl', v_app."PrivacyPolicyUrl",
                                'publishMethod', v_app."PublishMethod",
                                'externalDownloadUrl', v_app."ExternalDownloadUrl",
                                'modTag', v_app."ModTag",
                                'modDescription', v_app."ModDescription",
                                'status', v_app."Status",
                                'isFeatured', v_app."IsFeatured",
                                'isTrending', v_app."IsTrending",
                                'isRecommended', v_app."IsRecommended",
                                'isActive', v_app."IsActive",
                                'totalDownloads', v_app."TotalDownloads",
                                'averageRating', v_app."AverageRating",
                                'reviewCount', v_app."ReviewCount",
                                'createdAt', v_app."CreatedAt",
                                'approvedAt', v_app."ApprovedAt",
                                'screenshots', v_shots,
                                'versions', v_versions,
                                'currentFile', v_file,
                                'relatedApplications', v_related
                            ),
                            'pagination', NULL,
                            'errors', NULL,
                            'timestamp', v_now
                        )
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_categories(p_auth text)
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_items jsonb := '[]'::jsonb;
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'id', c."Id",
                        'name', c."Name",
                        'slug', c."Slug",
                        'description', c."Description",
                        'icon', c."Icon",
                        'imageUrl', c."ImageUrl",
                        'displayOrder', c."DisplayOrder",
                        'isActive', c."IsActive",
                        'createdAt', c."CreatedAt",
                        'applicationCount', COALESCE((
                            SELECT count(*) FROM public."Applications" a
                            WHERE a."CategoryId" = c."Id" AND a."Status" = 'Published' AND a."IsActive" = true
                        ), 0),
                        'totalDownloads', COALESCE((
                            SELECT sum(a."TotalDownloads") FROM public."Applications" a
                            WHERE a."CategoryId" = c."Id" AND a."Status" = 'Published'
                        ), 0)
                    ) ORDER BY c."DisplayOrder" ASC, c."Name" ASC), '[]'::jsonb)
                    INTO v_items
                    FROM public."ApplicationCategories" c
                    WHERE c."IsActive" = true;

                    RETURN jsonb_build_object(
                        'success', true,
                        'message', 'Success',
                        'data', v_items,
                        'pagination', NULL,
                        'errors', NULL,
                        'timestamp', now()
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_settings(p_auth text)
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_data jsonb;
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT jsonb_build_object(
                        'platformName', COALESCE(MAX(CASE WHEN "SettingKey" = 'Platform.Name' THEN "SettingValue" END), 'SolidBuilds'),
                        'tagline', COALESCE(MAX(CASE WHEN "SettingKey" = 'Platform.Tagline' THEN "SettingValue" END), 'Your destination for discovering exceptional applications.'),
                        'supportEmail', COALESCE(MAX(CASE WHEN "SettingKey" = 'Platform.SupportEmail' THEN "SettingValue" END), 'dhanusubramanir@gmail.com'),
                        'privacyDisclosure', COALESCE(MAX(CASE WHEN "SettingKey" = 'Platform.PrivacyDisclosure' THEN "SettingValue" END), ''),
                        'requireReviewApproval', lower(COALESCE(MAX(CASE WHEN "SettingKey" = 'Platform.RequireReviewApproval' THEN "SettingValue" END), 'false')) = 'true',
                        'allowPublicRegistration', lower(COALESCE(MAX(CASE WHEN "SettingKey" = 'Platform.AllowPublicRegistration' THEN "SettingValue" END), 'true')) <> 'false'
                    )
                    INTO v_data
                    FROM public."PlatformSettings"
                    WHERE "Category" NOT IN ('Coffee', 'Smtp');

                    RETURN jsonb_build_object(
                        'success', true,
                        'message', 'Success',
                        'data', v_data,
                        'pagination', NULL,
                        'errors', NULL,
                        'timestamp', now()
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_coffee(p_auth text)
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_amt_raw text;
                    v_amounts jsonb := '[99, 199, 499, 999]'::jsonb;
                    v_data jsonb;
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT MAX(CASE WHEN "SettingKey" = 'Coffee.SuggestedAmounts' THEN "SettingValue" END)
                    INTO v_amt_raw
                    FROM public."PlatformSettings"
                    WHERE "Category" = 'Coffee';

                    IF v_amt_raw IS NOT NULL AND trim(v_amt_raw) <> '' THEN
                        BEGIN
                            v_amounts := v_amt_raw::jsonb;
                        EXCEPTION WHEN OTHERS THEN
                            v_amounts := '[99, 199, 499, 999]'::jsonb;
                        END;
                    END IF;

                    SELECT jsonb_build_object(
                        'upiId', COALESCE(MAX(CASE WHEN "SettingKey" = 'Coffee.UpiId' THEN "SettingValue" END), 'solidbuilds@okicici'),
                        'payeeName', COALESCE(MAX(CASE WHEN "SettingKey" = 'Coffee.PayeeName' THEN "SettingValue" END), 'SolidBuilds Studio'),
                        'qrCodeImageUrl', NULLIF(trim(COALESCE(MAX(CASE WHEN "SettingKey" = 'Coffee.QrCodeImageUrl' THEN "SettingValue" END), '')), ''),
                        'suggestedAmounts', v_amounts,
                        'paymentInstructions', COALESCE(MAX(CASE WHEN "SettingKey" = 'Coffee.PaymentInstructions' THEN "SettingValue" END), 'Scan the UPI QR code or use your preferred Indian UPI app.'),
                        'thankYouMessage', COALESCE(MAX(CASE WHEN "SettingKey" = 'Coffee.ThankYouMessage' THEN "SettingValue" END), 'Thank you for supporting independent software distribution.')
                    )
                    INTO v_data
                    FROM public."PlatformSettings"
                    WHERE "Category" = 'Coffee';

                    RETURN jsonb_build_object(
                        'success', true,
                        'message', 'Success',
                        'data', v_data,
                        'pagination', NULL,
                        'errors', NULL,
                        'timestamp', now()
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_reviews(p_auth text, p_app_id integer DEFAULT NULL, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10)
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_page integer := GREATEST(1, COALESCE(p_page, 1));
                    v_page_size integer := LEAST(50, GREATEST(1, COALESCE(p_page_size, 10)));
                    v_total integer := 0;
                    v_items jsonb := '[]'::jsonb;
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT count(*)
                    INTO v_total
                    FROM public."ApplicationReviews" r
                    WHERE r."Status" = 'Approved'
                      AND (p_app_id IS NULL OR r."ApplicationId" = p_app_id);

                    SELECT COALESCE(jsonb_agg(row_json ORDER BY rn), '[]'::jsonb)
                    INTO v_items
                    FROM (
                        SELECT
                            row_number() OVER () AS rn,
                            jsonb_build_object(
                                'id', sub."Id",
                                'applicationId', sub."ApplicationId",
                                'applicationName', sub."ApplicationName",
                                'applicationLogoUrl', sub."ApplicationLogoUrl",
                                'userId', sub."UserId",
                                'userName', sub."UserName",
                                'userAvatarUrl', sub."UserAvatarUrl",
                                'rating', sub."Rating",
                                'title', sub."Title",
                                'content', sub."Content",
                                'status', sub."Status",
                                'isReported', sub."IsReported",
                                'reportCount', sub."ReportCount",
                                'reportReason', sub."ReportReason",
                                'moderationNotes', sub."ModerationNotes",
                                'createdAt', sub."CreatedAt",
                                'moderatedAt', sub."ModeratedAt"
                            ) AS row_json
                        FROM (
                            SELECT r.*, a."Name" AS "ApplicationName", a."LogoUrl" AS "ApplicationLogoUrl",
                                   u."FullName" AS "UserName", u."ProfilePictureUrl" AS "UserAvatarUrl"
                            FROM public."ApplicationReviews" r
                            JOIN public."Applications" a ON a."Id" = r."ApplicationId"
                            JOIN public."Users" u ON u."Id" = r."UserId"
                            WHERE r."Status" = 'Approved'
                              AND (p_app_id IS NULL OR r."ApplicationId" = p_app_id)
                            ORDER BY r."CreatedAt" DESC
                            OFFSET (v_page - 1) * v_page_size
                            LIMIT v_page_size
                        ) sub
                    ) ordered;

                    RETURN jsonb_build_object(
                        'success', true,
                        'message', 'Success',
                        'data', v_items,
                        'pagination', jsonb_build_object(
                            'page', v_page,
                            'pageSize', v_page_size,
                            'totalCount', v_total,
                            'totalPages', ceil(v_total::numeric / v_page_size)::integer
                        ),
                        'errors', NULL,
                        'timestamp', now()
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_rating_breakdown(p_auth text, p_app_id integer)
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_app_name text;
                    v_total integer := 0;
                    v_avg numeric := 0;
                    v_dist jsonb := '[]'::jsonb;
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT "Name" INTO v_app_name FROM public."Applications" WHERE "Id" = p_app_id LIMIT 1;
                    IF v_app_name IS NULL THEN
                        RETURN jsonb_build_object('found', false);
                    END IF;

                    SELECT count(*), COALESCE(round(avg("Rating")::numeric, 2), 0)
                    INTO v_total, v_avg
                    FROM public."ApplicationReviews"
                    WHERE "ApplicationId" = p_app_id AND "Status" = 'Approved';

                    SELECT jsonb_agg(jsonb_build_object(
                        'stars', s.star,
                        'count', COALESCE(cnt, 0),
                        'percentage', CASE WHEN v_total = 0 THEN 0 ELSE round((COALESCE(cnt, 0) * 100.0 / v_total)::numeric, 1) END
                    ) ORDER BY s.star DESC)
                    INTO v_dist
                    FROM generate_series(1, 5) AS s(star)
                    LEFT JOIN (
                        SELECT "Rating", count(*) AS cnt
                        FROM public."ApplicationReviews"
                        WHERE "ApplicationId" = p_app_id AND "Status" = 'Approved'
                        GROUP BY "Rating"
                    ) rc ON rc."Rating" = s.star;

                    RETURN jsonb_build_object(
                        'found', true,
                        'body', jsonb_build_object(
                            'success', true,
                            'message', 'Success',
                            'data', jsonb_build_object(
                                'applicationId', p_app_id,
                                'applicationName', v_app_name,
                                'averageRating', v_avg,
                                'totalReviews', v_total,
                                'distribution', v_dist
                            ),
                            'pagination', NULL,
                            'errors', NULL,
                            'timestamp', now()
                        )
                    );
                END;
                $edge_fn$;

                CREATE OR REPLACE FUNCTION public.edge_store_record_download(
                    p_auth text,
                    p_app_id integer,
                    p_platform text DEFAULT '',
                    p_ip text DEFAULT '',
                    p_ua text DEFAULT ''
                )
                RETURNS jsonb
                LANGUAGE plpgsql
                SECURITY DEFINER
                SET search_path = public, pg_catalog, pg_temp
                AS $edge_fn$
                DECLARE
                    v_app record;
                    v_ver_id integer;
                    v_file record;
                    v_now timestamptz := now();
                    v_is_ext boolean;
                    v_dl_url text;
                BEGIN
                    PERFORM public.edge_assert_auth(p_auth);

                    SELECT * INTO v_app
                    FROM public."Applications"
                    WHERE "Id" = p_app_id AND "Status" = 'Published' AND "IsActive" = true
                    LIMIT 1;

                    IF v_app."Id" IS NULL THEN
                        RETURN jsonb_build_object('found', false);
                    END IF;

                    SELECT "Id" INTO v_ver_id
                    FROM public."ApplicationVersions"
                    WHERE "ApplicationId" = p_app_id
                    ORDER BY "IsCurrent" DESC, "ReleaseDate" DESC
                    LIMIT 1;

                    SELECT "OriginalFileName", "Sha256Hash" INTO v_file
                    FROM public."ApplicationFiles"
                    WHERE "ApplicationId" = p_app_id
                    ORDER BY "CreatedAt" DESC
                    LIMIT 1;

                    INSERT INTO public."ApplicationDownloads" (
                        "ApplicationId", "ApplicationVersionId", "IpAddress",
                        "Country", "City", "Platform", "Browser", "OperatingSystem",
                        "DeviceType", "DownloadedAt", "IsSampleData", "CreatedAt", "IsActive"
                    )
                    VALUES (
                        p_app_id, v_ver_id, LEFT(COALESCE(NULLIF(trim(p_ip), ''), '0.0.0.0'), 64),
                        'Edge', 'Cloudflare', LEFT(COALESCE(NULLIF(trim(p_platform), ''), 'Web'), 50),
                        'EdgeBrowser', 'EdgeOS', 'Desktop', v_now, false, v_now, true
                    );

                    UPDATE public."Applications"
                    SET "TotalDownloads" = "TotalDownloads" + 1
                    WHERE "Id" = p_app_id
                    RETURNING "TotalDownloads" INTO v_app."TotalDownloads";

                    v_is_ext := (lower(COALESCE(v_app."PublishMethod", '')) = 'externalurl' AND trim(COALESCE(v_app."ExternalDownloadUrl", '')) <> '');
                    v_dl_url := CASE
                        WHEN v_is_ext THEN trim(v_app."ExternalDownloadUrl")
                        ELSE '/api/applications/' || p_app_id::text || '/file'
                    END;

                    RETURN jsonb_build_object(
                        'found', true,
                        'body', jsonb_build_object(
                            'success', true,
                            'message', 'Download initialized.',
                            'data', jsonb_build_object(
                                'applicationId', p_app_id,
                                'applicationName', v_app."Name",
                                'version', v_app."CurrentVersion",
                                'downloadUrl', v_dl_url,
                                'isExternal', v_is_ext,
                                'fileName', CASE WHEN v_is_ext THEN NULL ELSE v_file."OriginalFileName" END,
                                'sha256Hash', CASE WHEN v_is_ext THEN NULL ELSE v_file."Sha256Hash" END,
                                'totalDownloads', v_app."TotalDownloads",
                                'downloadedAt', v_now
                            ),
                            'pagination', NULL,
                            'errors', NULL,
                            'timestamp', v_now
                        )
                    );
                END;
                $edge_fn$;

                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                        GRANT EXECUTE ON FUNCTION public.edge_store_applications(text, jsonb) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_application_detail(text, integer) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_categories(text) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_settings(text) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_coffee(text) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_reviews(text, integer, integer, integer) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_rating_breakdown(text, integer) TO anon;
                        GRANT EXECUTE ON FUNCTION public.edge_store_record_download(text, integer, text, text, text) TO anon;
                    END IF;
                END $$;
                """);
        }
        catch (Exception ex)
        {
            // Ignore cleanly if current database user does not own target functions/tables
            Console.Error.WriteLine($"[DbInitializer] EnsureEdgeStorefrontFunctionsAsync skipped: {ex.Message}");
        }
    }
}
