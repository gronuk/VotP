/// The only class that touches data. Rewrite this to change databases.
Class VotP.Store Extends %RegisteredObject
{

ClassMethod SetRating(userId As %String, videoId As %String, score As %Integer) As %Status
{
    quit ..Write(userId, videoId, +score)
}

ClassMethod DeleteRating(userId As %String, videoId As %String) As %Status
{
    quit ..Write(userId, videoId, "")
}

/// Returns "" if the user has not rated the video (0 is a real score)
ClassMethod GetScore(userId As %String, videoId As %String) As %String
{
    if '##class(VotP.Rating).UserVideoExists(userId, videoId, .id) quit ""
    quit ##class(VotP.Rating).%OpenId(id).Score
}

/// Array of 6 totals, index = stars
ClassMethod GetBreakdown(videoId As %String) As %DynamicArray
{
    set counts = []
    for score = 0:1:5 do counts.%Push(+$get(^VotP.Count(videoId, score)))
    quit counts
}

/// score = "" deletes the rating.
/// Counts use SET under a per-video lock, not $INCREMENT,
/// because $INCREMENT is not undone by TROLLBACK.
ClassMethod Write(userId As %String, videoId As %String, score As %String) As %Status [ Private ]
{
    lock +^VotP.Lock(videoId):5
    if '$test quit $$$ERROR($$$GeneralError, "busy")

    set sc = $$$OK, level = $tlevel
    try {
        tstart
        set rating = ""
        if ##class(VotP.Rating).UserVideoExists(userId, videoId, .id) {
            set rating = ##class(VotP.Rating).%OpenId(id, , .sc)
            $$$ThrowOnError(sc)
            do ..Adjust(videoId, rating.Score, -1)
        }
        if score = "" {
            if $isobject(rating) {
                $$$ThrowOnError(##class(VotP.Rating).%DeleteId(id))
            }
        } else {
            if '$isobject(rating) {
                set rating = ##class(VotP.Rating).%New()
                set rating.UserId = userId, rating.VideoId = videoId
            }
            set rating.Score = score
            set rating.UpdatedAt = $zdatetime($ztimestamp, 3)
            $$$ThrowOnError(rating.%Save())
            do ..Adjust(videoId, score, 1)
        }
        tcommit
    } catch ex {
        set sc = ex.AsStatus()
    }
    if $tlevel > level trollback 1
    lock -^VotP.Lock(videoId)
    quit sc
}

ClassMethod Adjust(videoId As %String, score As %Integer, delta As %Integer) [ Private ]
{
    set ^VotP.Count(videoId, score) = $get(^VotP.Count(videoId, score)) + delta
}

/// Counts are a cache. Run this (with no traffic) to rebuild them from the ratings.
ClassMethod RebuildCounts()
{
    kill ^VotP.Count
    set rs = ##class(%SQL.Statement).%ExecDirect(,
        "SELECT VideoId, Score, COUNT(*) AS Total FROM VotP.Rating GROUP BY VideoId, Score")
    while rs.%Next() {
        set ^VotP.Count(rs.%Get("VideoId"), rs.%Get("Score")) = rs.%Get("Total")
    }
}

}
